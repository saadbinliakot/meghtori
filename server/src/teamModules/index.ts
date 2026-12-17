import express, { type Request, type Response, type NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import axios from 'axios';
axios.defaults.timeout = 15000;
import { z } from 'zod';
import { registerUser, loginUser } from '../services/authService';
import { parseOrThrow } from '../utils/validate';
import User from '../models/User';
import Port from '../models/Port';
import '../middleware/auth';
import { InventoryLock, Booking, OwnedRoute } from './models';
import { changeBoat,changeRoute,changeTrip,dashboard,fail,objectId,searchTrips,seatMap } from './inventory';
import { hold, release, checkout, validatePayment, demoPayment, myBookings, ticketQR, monitorStorms, riskLimit } from './bookings';
import { seedCatalog } from './seed';

const api=express.Router();
function auth(...roles:string[]) {
  return async (req:Request,_res:Response,next:NextFunction)=>{
    try {
      const token=req.cookies.team_token || req.headers.authorization?.replace(/^Bearer /,'');
      if (!token) fail('Please sign in',401,'UNAUTHENTICATED');
      let payload: {userId:string};
      try {payload=jwt.verify(token,process.env.JWT_SECRET!) as {userId:string};} catch {fail('Please sign in again',401,'UNAUTHENTICATED');}
      const user=await User.findById(payload.userId);
      if (!user) fail('Account not found',401);
      if (roles.length && !roles.includes(user.role)) fail('Permission denied',403,'FORBIDDEN');
      req.user={userId:String(user._id),role:user.role};next();
    } catch(e){next(e);}
  };
}
const uid=(req:Request)=>req.user!.userId;
const id=(req:Request)=>parseOrThrow(objectId,req.params.id);
const publicUser=(u:InstanceType<typeof User>)=>({id:u._id,name:u.name,email:u.email,role:u.role});
api.get('/health',(_req,res)=>res.json({ok:true,module:'Team modules',riskLimit,paymentMode:process.env.TEAM_PAYMENT_MODE==='demo'?'demo':'sandbox'}));
api.post('/auth/register',async(req,res)=>{
  const v=parseOrThrow(z.object({name:z.string().trim().min(2).max(80),email:z.string().email(),password:z.string().min(8).max(72),role:z.enum(['traveller','operator'])}),req.body);
  res.status(201).json(publicUser(await registerUser(v.name,v.email,v.password,v.role)));
});
api.post('/auth/login',async(req,res)=>{
  const v=parseOrThrow(z.object({email:z.string().email(),password:z.string().min(1).max(72)}),req.body);
  const {user,token}=await loginUser(v.email,v.password);
  res.cookie('team_token',token,{httpOnly:true,sameSite:'lax',secure:process.env.TEAM_COOKIE_SECURE==='true',maxAge:604800000,path:'/api/v1/team-modules'}).json(publicUser(user));
});
api.post('/auth/logout',(_req,res)=>res.clearCookie('team_token',{path:'/api/v1/team-modules'}).json({ok:true}));
api.get('/auth/me',auth(),async(req,res)=>res.json(publicUser((await User.findById(uid(req)))!)));
api.get('/ports',async(_req,res)=>res.json(await Port.find().sort({name:1})));
api.get('/search',async(req,res)=>{
  const v=parseOrThrow(z.object({from:objectId,to:objectId,date:z.string()}),req.query);
  res.json(await searchTrips(v.from,v.to,v.date));
});
api.get('/trips/:id/seats',async(req,res)=>res.json(await seatMap(id(req))));
api.get('/operator/dashboard',auth('operator','admin'),async(req,res)=>res.json(await dashboard(uid(req),req.user!.role==='admin')));
api.post('/operator/boats',auth('operator'),async(req,res)=>res.status(201).json(await changeBoat(uid(req),undefined,req.body)));
api.put('/operator/boats/:id',auth('operator'),async(req,res)=>res.json(await changeBoat(uid(req),id(req),req.body)));
api.delete('/operator/boats/:id',auth('operator','admin'),async(req,res)=>res.json(await changeBoat(uid(req),id(req),null,true,req.user!.role==='admin')));
api.post('/operator/routes',auth('operator'),async(req,res)=>res.status(201).json(await changeRoute(uid(req),undefined,req.body)));
api.put('/operator/routes/:id',auth('operator'),async(req,res)=>res.json(await changeRoute(uid(req),id(req),req.body)));
api.delete('/operator/routes/:id',auth('operator'),async(req,res)=>res.json(await changeRoute(uid(req),id(req),null,true)));
api.post('/operator/trips',auth('operator'),async(req,res)=>res.status(201).json(await changeTrip(uid(req),undefined,req.body)));
api.put('/operator/trips/:id',auth('operator'),async(req,res)=>res.json(await changeTrip(uid(req),id(req),req.body)));
api.delete('/operator/trips/:id',auth('operator'),async(req,res)=>res.json(await changeTrip(uid(req),id(req),null,true)));
api.post('/holds',auth('traveller'),async(req,res)=>res.status(201).json(await hold(uid(req),req.body)));
api.delete('/holds/:id',auth('traveller'),async(req,res)=>res.json(await release(uid(req),id(req))));
api.post('/bookings/:id/checkout',auth('traveller'),async(req,res)=>res.json(await checkout(uid(req),id(req),req.body)));
api.get('/bookings',auth('traveller'),async(req,res)=>res.json(await myBookings(uid(req))));
api.get('/bookings/:id/tickets/:ticketNo/qr',auth('traveller'),async(req,res)=>{
  const qr=await ticketQR(uid(req),id(req),String(req.params.ticketNo));
  res.type('png').set('Cache-Control','no-store').send(qr);
});
api.post('/bookings/:id/demo-pay',auth('traveller'),async(req,res)=>{await demoPayment(uid(req),id(req));res.json({ok:true});});
api.post('/payments/success',async(req,res)=>{await validatePayment(req.body);res.redirect(303,(process.env.TEAM_CLIENT_URL||'http://localhost:5173')+'/team-modules?view=bookings&payment=success');});
api.post('/payments/ipn',async(req,res)=>{await validatePayment(req.body);res.json({received:true});});
// Fail/cancel redirects do not trust unverified callback data or release a paid seat.
// Unpaid reservations automatically stop blocking seats at expiresAt.
for (const action of ['fail','cancel']) api.post('/payments/'+action,(_req,res)=>res.redirect(303,(process.env.TEAM_CLIENT_URL||'http://localhost:5173')+'/team-modules?view=bookings&payment='+action));
api.post('/admin/storm-check',auth('admin'),async(_req,res)=>res.json(await monitorStorms()));
export async function initializeTeamModules(){
  if (!process.env.JWT_SECRET) console.warn('JWT_SECRET is not set in server/.env; team modules are using the development fallback secret');
  if (!Number.isFinite(riskLimit)||riskLimit<0||riskLimit>100) throw new Error('RISK_LIMIT must be 0–100');
  await Promise.all([Booking.init(),OwnedRoute.init(),InventoryLock.init()]);
  await InventoryLock.updateOne({_id:'inventory'},{$setOnInsert:{revision:0}},{upsert:true});
  await seedCatalog();
  const check=()=>monitorStorms().catch(e=>console.error('Storm monitor:',e.message));
  void check();
  setInterval(check,5*60*1000);
}

export { api as teamModulesRouter };
