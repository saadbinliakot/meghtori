import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import axios from 'axios';
import { z } from 'zod';
import Trip from '../models/Trip';
import Vessel from '../models/Vessel';
import User from '../models/User';
import Route from '../models/Route';
import RiskCache from '../models/RiskCache';
import { getRiskScore } from '../services/riskService';
import { parseOrThrow } from '../utils/validate';
import { Booking, OwnedRoute } from './models';
import { fail, labels, locked, objectId, occupied } from './inventory';

const SANDBOX = 'https://sandbox.sslcommerz.com';
const VALIDATOR = SANDBOX + '/validator/api/merchantTransIDvalidationAPI.php';
const holdMinutes = 10;
export const riskLimit = Number(process.env.RISK_LIMIT ?? 75);
const demo = () => process.env.TEAM_PAYMENT_MODE === 'demo';
const base = () => process.env.TEAM_PUBLIC_URL || 'http://localhost:5000';
function credentials() {
  const store_id = process.env.SSLCOMMERZ_STORE_ID;
  const store_passwd = process.env.SSLCOMMERZ_STORE_PASSWORD;
  if (!store_id || !store_passwd) fail('Configure SSLCommerz sandbox credentials, or explicitly enable demo mode.',503,'PAYMENT_CONFIG');
  return {store_id,store_passwd,format:'json',v:'1'};
}
type BookingDoc = InstanceType<typeof Booking>;
function ticketRecords(b: BookingDoc) {
  return b.seats.map(seat => {
    const ticketNo = 'MT-' + randomUUID().slice(0,12).toUpperCase();
    return {seat,ticketNo,token: jwt.sign({ ticketNo, seat, bookingId: String(b._id), tripId: String(b.tripId) }, process.env.JWT_SECRET!, {expiresIn:'365d'})};
  });
}
export async function hold(userId: string, body: unknown) {
  const {tripId,seats} = parseOrThrow(z.object({tripId:objectId,seats:z.array(z.string().min(1).max(8)).min(1).max(10)}),body);
  if (new Set(seats).size !== seats.length) fail('Select distinct seats');
  return locked(async s => {
    const trip = await Trip.findOne({_id:tripId,status:'scheduled',departureTime:{$gt:new Date()}}).session(s);
    if (!trip || !await Vessel.exists({_id:trip.vesselId}).session(s) || !await OwnedRoute.exists({_id:trip.routeId,active:true}).session(s)) fail('Trip unavailable',409);
    const valid = labels(trip.totalSeats);
    if (seats.some(seat => !valid.includes(seat))) fail('Invalid seat');
    const busy = await occupied(tripId,s);
    if (seats.some(seat => busy.has(seat))) fail('A selected seat is already taken or held. Refresh the seat map.',409,'SEAT_TAKEN');
    const subtotal = trip.pricePerSeat * seats.length;
    const serviceFee = Math.round(subtotal * .025);
    const guaranteeFee = seats.length * 20;
    const expiresAt = new Date(Math.min(Date.now()+holdMinutes*60000,+trip.departureTime));
    return (await Booking.create([{userId,tripId,seats,subtotal,serviceFee,guaranteeFee,total:subtotal+serviceFee+guaranteeFee,status:'held',expiresAt}],{session:s}))[0];
  });
}
export async function release(userId: string, id: string) {
  return locked(async s => {
    const b = await Booking.findOneAndUpdate({_id:id,userId,status:'held'},{status:'cancelled'},{session:s});
    if (!b) fail('Only an unpaid hold can be released',409);
    return {released:true};
  });
}
export async function checkout(userId: string, id: string, body: unknown) {
  const {phone} = parseOrThrow(z.object({phone:z.string().regex(/^01\d{9}$/, 'Enter an 11-digit Bangladesh mobile number')}),body);
  if (!demo()) credentials();
  const b = await locked(async s => {
    const booking = await Booking.findOne({_id:id,userId}).session(s);
    if (!booking || booking.expiresAt <= new Date()) fail('Seat hold expired; choose seats again',409);
    if (booking.status === 'pending_payment' && booking.paymentUrl) return booking;
    if (booking.status !== 'held') fail('Checkout already started or unavailable',409);
    booking.status='pending_payment'; booking.tranId='RG'+randomUUID().replace(/-/g,'').slice(0,26);
    booking.paymentMode=demo()?'demo':'sandbox';
    return booking.save({session:s});
  });
  if (b.paymentUrl) return {paymentUrl:b.paymentUrl,mode:b.paymentMode};
  try {
    let paymentUrl: string;
    if (b.paymentMode === 'demo') paymentUrl = '/team-modules?demo='+b._id;
    else {
      const user = await User.findById(userId);
      if (!user) fail('User not found',404);
      const callback = base()+'/api/v1/team-modules/payments/';
      const params = new URLSearchParams({
        ...credentials(), total_amount:b.total.toFixed(2),currency:'BDT',tran_id:b.tranId!,
        success_url:callback+'success',fail_url:callback+'fail',cancel_url:callback+'cancel',ipn_url:callback+'ipn',
        cus_name:user.name,cus_email:user.email,cus_phone:phone,cus_add1:'Bangladesh',cus_city:'Dhaka',cus_state:'Dhaka',cus_postcode:'1000',cus_country:'Bangladesh',
        shipping_method:'NO',num_of_item:String(b.seats.length),product_name:'Meghtori Ferry Ticket',product_category:'Travel',product_profile:'general',
      });
      const {data} = await axios.post(SANDBOX+'/gwprocess/v4/api.php',params.toString(),{headers:{'Content-Type':'application/x-www-form-urlencoded'},timeout:15000});
      if (data.status!=='SUCCESS' || typeof data.GatewayPageURL!=='string' || !data.GatewayPageURL.startsWith('https://')) fail('Sandbox could not start payment',502,'GATEWAY_ERROR');
      paymentUrl=data.GatewayPageURL;
    }
    await Booking.updateOne({_id:b._id,status:'pending_payment'},{$set:{paymentUrl}});
    return {paymentUrl,mode:b.paymentMode};
  } catch {
    // Keep the transaction reference: a delayed gateway callback must still be reconciled.
    fail('Payment initiation failed. Wait for the hold to expire before trying again.',502,'GATEWAY_ERROR');
  }
}
async function confirm(tranId: string, mode: 'demo'|'sandbox', bankTranId: string, valId: string, flagged = false) {
  return locked(async s => {
    const b = await Booking.findOne({tranId,paymentMode:mode}).session(s);
    if (!b) fail('Unknown payment',404);
    if (b.valId) return b; // idempotent duplicate IPN or callback
    const trip = await Trip.findOne({_id:b.tripId,status:'scheduled',departureTime:{$gt:new Date()}}).session(s);
    b.bankTranId=bankTranId; b.valId=valId;
    if (flagged || b.status!=='pending_payment' || b.expiresAt<=new Date() || !trip) {
      b.status='refund_pending'; b.refundNote=flagged?'Gateway marked payment as risky':'Payment arrived after reservation expired or trip was removed';
    } else { b.status='confirmed'; b.set("tickets",ticketRecords(b)); }
    return b.save({session:s});
  });
}
export async function demoPayment(userId: string,id: string) {
  if (!demo()) fail('Demo mode disabled',403);
  const b = await Booking.findOne({_id:id,userId,paymentMode:'demo',status:'pending_payment'});
  if (!b || !b.tranId) fail('Demo checkout not found',404);
  return confirm(b.tranId,'demo','DEMO-'+b.tranId,'DEMO-'+b.tranId);
}
export async function validatePayment(body: unknown) {
  const {tran_id,val_id} = parseOrThrow(z.object({tran_id:z.string().min(1).max(50),val_id:z.string().min(1).max(100)}),body);
  const b = await Booking.findOne({tranId:tran_id,paymentMode:'sandbox'});
  if (!b) fail('Unknown transaction',404);
  const {data} = await axios.get(SANDBOX+'/validator/api/validationserverAPI.php',{params:{...credentials(),val_id},timeout:15000});
  if (!['VALID','VALIDATED'].includes(data.status) || data.tran_id!==tran_id || Number(data.amount)!==b.total || data.currency!=='BDT' || !data.bank_tran_id) fail('Gateway did not validate transaction',400,'INVALID_PAYMENT');
  return confirm(tran_id,'sandbox',data.bank_tran_id,val_id,Number(data.risk_level ?? 0)!==0);
}
export async function myBookings(userId: string) {
  const rows = await Booking.find({userId}).sort({createdAt:-1}).populate({path:'tripId',populate:[{path:'vesselId'},{path:'routeId',populate:['fromPort','toPort']}]});
  return rows.map(b => {
    const x=b.toObject();
    return {...x,status:['held','pending_payment'].includes(b.status) && b.expiresAt<=new Date()?'expired':b.status,tickets:b.tickets.map(t=>({seat:t.seat,ticketNo:t.ticketNo}))};
  });
}
export async function ticketQR(userId:string,id:string,ticketNo:string) {
  const b = await Booking.findOne({_id:id,userId,status:{$in:['confirmed','rescheduled']}});
  const ticket=b?.tickets.find(t=>t.ticketNo===ticketNo);
  if (!ticket?.token) fail('Ticket not found or no longer valid',404);
  return QRCode.toBuffer(ticket.token,{width:300,margin:2});
}

// Reuse Saad's scoring service; reject missing weather instead of assuming low risk.
export async function tripRisk(trip: InstanceType<typeof Trip>):Promise<number|null> {
  const route=await Route.findById(trip.routeId);
  if (!route) return null;
  const local=new Date(+trip.departureTime+6*3600000).toISOString();
  const date=local.slice(0,10),time=local.slice(11,16);
  try {
    const result=await getRiskScore(route.routeId,date,time);
    const hourly=await RiskCache.findOne({routeId:route.routeId,date,time:'hourly-weather',expiresAt:{$gt:new Date()}});
    if (!hourly) return null;
    const weather=hourly.data as {marineHours?:string[],forecastHours?:string[],waveHeights?:number[],windsKmh?:number[],rainPcts?:number[]};
    const hour=local.slice(0,13);
    const m=weather.marineHours?.findIndex(x=>x.startsWith(hour))??-1;
    const f=weather.forecastHours?.findIndex(x=>x.startsWith(hour))??-1;
    if (m<0 || f<0 || ![weather.waveHeights?.[m],weather.windsKmh?.[f],weather.rainPcts?.[f]].every(x=>typeof x==='number' && Number.isFinite(x))) return null;
    const score=Number(result.score);
    return Number.isFinite(score)&&score>=0&&score<=100?score:null;
  } catch { return null; }
}
export async function applyStorm(id:string, score:number, alternativeId?:string) {
  return locked(async s => {
    const b=await Booking.findOne({_id:id,status:{$in:['confirmed','rescheduled']}}).session(s);
    if (!b) return;
    const old=await Trip.findById(b.tripId).session(s);
    if (!old || old.departureTime<=new Date() || score<=riskLimit) return;
    b.riskScore=score;
    const alt=alternativeId?await Trip.findOne({_id:alternativeId,routeId:old.routeId,status:'scheduled',departureTime:{$gt:old.departureTime}}).session(s):null;
    if (alt && alt.departureTime>new Date()) {
      const busy=await occupied(alt._id,s);
      const free=labels(alt.totalSeats).filter(x=>!busy.has(x));
      if (free.length>=b.seats.length) {
        b.originalTripId=b.originalTripId??b.tripId; b.tripId=alt._id;
        b.seats=free.slice(0,b.seats.length); b.status='rescheduled'; b.set("tickets",ticketRecords(b));
        return b.save({session:s});
      }
    }
    b.status='refund_pending'; b.set("tickets",[]); b.refundNote='Storm guarantee: risk '+score+' exceeds '+riskLimit;
    return b.save({session:s});
  });
}
let checking=false;
export async function monitorStorms() {
  if (checking) return {running:true};
  checking=true;
  try {
    const future=await Trip.find({departureTime:{$gt:new Date(),$lte:new Date(Date.now()+7*86400000)},status:'scheduled'});
    const bookings=await Booking.find({tripId:{$in:future.map(t=>t._id)},status:{$in:['confirmed','rescheduled']}});
    const scores=new Map<string,number|null>();
    const risk=async (t:InstanceType<typeof Trip>)=>{
      if (!scores.has(String(t._id))) scores.set(String(t._id),await tripRisk(t));
      return scores.get(String(t._id))!;
    };
    let affected=0;
    for (const b of bookings) {
      const trip=future.find(t=>String(t._id)===String(b.tripId));
      if (!trip) continue;
      const score=await risk(trip);
      if (score===null || score<=riskLimit) continue;
      const alternatives=future.filter(t=>String(t.routeId)===String(trip.routeId)&&t.departureTime>trip.departureTime&&new Date(+t.departureTime+21600000).toISOString().slice(0,10)!==new Date(+trip.departureTime+21600000).toISOString().slice(0,10)).sort((a,b)=>+a.departureTime-+b.departureTime);
      let alternativeId:string|undefined;
      for (const alt of alternatives) {
        const altScore=await risk(alt);
        if (altScore!==null && altScore<=riskLimit && alt.totalSeats-(await occupied(alt._id)).size>=b.seats.length) {alternativeId=String(alt._id);break;}
      }
      await applyStorm(String(b._id),score,alternativeId);affected++;
    }
    await processRefunds();
    return {checked:bookings.length,affected};
  } finally {checking=false;}
}
export async function processRefunds() {
  for (const b of await Booking.find({status:'refund_pending'})) {
    try {
      if (b.paymentMode==='demo') {
        await Booking.updateOne({_id:b._id,status:'refund_pending'},{status:'refunded',refundRef:'DEMO-REFUND-'+b._id});continue;
      }
      if (!b.bankTranId) continue;
      if (!b.refundRef) {
        const {data}=await axios.get(VALIDATOR,{params:{...credentials(),bank_tran_id:b.bankTranId,refund_trans_id:'RF'+b._id,refund_amount:b.total.toFixed(2),refund_remarks:b.refundNote??'Storm guarantee'},timeout:15000});
        if (data.APIConnect==='DONE' && ['success','processing'].includes(data.status) && data.refund_ref_id) await Booking.updateOne({_id:b._id},{refundRef:data.refund_ref_id});
      } else {
        const {data}=await axios.get(VALIDATOR,{params:{...credentials(),refund_ref_id:b.refundRef},timeout:15000});
        if (data.APIConnect==='DONE' && String(data.status).toLowerCase()==='refunded') await Booking.updateOne({_id:b._id},{status:'refunded'});
      }
    } catch { /* keep pending and retry; never claim refund without gateway confirmation */ }
  }
}
