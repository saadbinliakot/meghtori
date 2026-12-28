import Port from '../models/Port';
import User from '../models/User';
import Operator from '../models/Operator';
import Vessel from '../models/Vessel';
import Trip from '../models/Trip';
import CoreRoute from '../models/Route';
import { OwnedRoute } from './models';
import bcrypt from 'bcryptjs';

// Non-destructive and idempotent. Port coordinates use the existing project seed.
const ports = [
    { code: 'TEKNAF',     name: 'Teknaf',           nameBn: 'টেকনাফ',        lat: 20.8641, lon: 92.3062, district: "Cox's Bazar" },
    { code: 'STMARTIN',   name: "Saint Martin's",   nameBn: 'সেন্ট মার্টিন', lat: 20.6283, lon: 92.3220, district: "Cox's Bazar" },
    { code: 'CHITTAGONG', name: 'Chattogram',       nameBn: 'চট্টগ্রাম',     lat: 22.2950, lon: 91.8050, district: 'Chattogram' },
    { code: 'CHANDPUR',   name: 'Chandpur',         nameBn: 'চাঁদপুর',       lat: 23.2290, lon: 90.6420, district: 'Chandpur' },
    { code: 'BARISAL',    name: 'Barishal',         nameBn: 'বরিশাল',        lat: 22.6950, lon: 90.3760, district: 'Barishal' },
    { code: 'DHAKA',      name: 'Dhaka (Sadarghat)',nameBn: 'ঢাকা (সদরঘাট)', lat: 23.7040, lon: 90.4080, district: 'Dhaka' },
    { code: 'KAPTAI',     name: 'Kaptai',           nameBn: 'কাপ্তাই',       lat: 22.4987, lon: 92.2232, district: 'Rangamati' },
    { code: 'HATIYA',     name: 'Hatiya',           nameBn: 'হাতিয়া',       lat: 22.3600, lon: 91.1200, district: 'Noakhali' },
];
export async function seedCatalog(){
  for(const p of ports) await Port.updateOne({code:p.code},{$setOnInsert:p},{upsert:true});

  const routeSpecs = [
    ['r_teknaf_stmartin','TEKNAF','STMARTIN',27,150],
    ['r_stmartin_teknaf','STMARTIN','TEKNAF',27,150],
    ['r_chittagong_hatiya','CHITTAGONG','HATIYA',90,300],
    ['r_hatiya_chittagong','HATIYA','CHITTAGONG',90,300],
    ['r_dhaka_barisal','DHAKA','BARISAL',142,480],
    ['r_barisal_dhaka','BARISAL','DHAKA',142,480],
    ['r_dhaka_chandpur','DHAKA','CHANDPUR',67,180],
    ['r_chandpur_dhaka','CHANDPUR','DHAKA',67,180],
    ['r_chittagong_kaptai','CHITTAGONG','KAPTAI',59,240],
    ['r_kaptai_chittagong','KAPTAI','CHITTAGONG',59,240],
    ['r_barisal_chandpur','BARISAL','CHANDPUR',76,210],
    ['r_chandpur_barisal','CHANDPUR','BARISAL',76,210],
    ['r_dhaka_hatiya','DHAKA','HATIYA',181,600],
    ['r_hatiya_dhaka','HATIYA','DHAKA',181,600],
  ] as const;
  for (const [routeId,fromCode,toCode,distanceKm,usualDurationMin] of routeSpecs) {
    const fromPort = await Port.findOne({ code: fromCode });
    const toPort = await Port.findOne({ code: toCode });
    if (!fromPort || !toPort) continue;
    await CoreRoute.updateOne(
      { routeId },
      { $setOnInsert: { routeId, fromPort: fromPort._id, toPort: toPort._id, distanceKm, usualDurationMin, waypoints: [], active: true } },
      { upsert: true }
    );
  }

  if(process.env.TEAM_ADMIN_EMAIL && process.env.TEAM_ADMIN_PASSWORD){
    const email=process.env.TEAM_ADMIN_EMAIL.toLowerCase();
    if(process.env.TEAM_ADMIN_PASSWORD.length<8) throw new Error('Admin password must be at least 8 characters');
    await User.updateOne({email},{$setOnInsert:{name:'Meghtori Admin',email,passwordHash:await bcrypt.hash(process.env.TEAM_ADMIN_PASSWORD,10),role:'admin'}},{upsert:true});
  }
  if(process.env.TEAM_SEED_DEMO!=='true') return;
  const seedPassword=process.env.TEAM_DEMO_PASSWORD;
  if(!seedPassword||seedPassword.length<8) throw new Error('Set TEAM_DEMO_PASSWORD for demo accounts');
  const users=[];
  for(const [email,name,role] of [['team.operator@example.test','Blue Wave Launch','operator'],['team.traveller@example.test','Team Traveller','traveller']] as const){
    users.push(await User.findOneAndUpdate({email},{$setOnInsert:{name,email,passwordHash:await bcrypt.hash(seedPassword,10),role}},{upsert:true,returnDocument:'after'}));
  }
  const op=await Operator.findOneAndUpdate({userId:users[0]!._id},{$setOnInsert:{companyName:'Blue Wave Launch',verified:true}},{upsert:true,returnDocument:'after'});
  // Seed the sample listing only once; do not recreate deleted data on later starts.
  const existing=await OwnedRoute.findOne({routeId:'r_teknaf_stmartin'});
  if(existing)return;
  const from=await Port.findOne({code:'TEKNAF'}),to=await Port.findOne({code:'STMARTIN'});
  const route=await OwnedRoute.create({routeId:'r_teknaf_stmartin',ownerId:op!._id,fromPort:from!._id,toPort:to!._id,distanceKm:30,usualDurationMin:150,active:true});
  const boat=await Vessel.create({operatorId:op!._id,name:'BW-01 Meghna',capacity:20,type:'launch'});
  for(let d=1;d<=7;d++){
    const date=new Date(Date.now()+6*3600000+d*86400000).toISOString().slice(0,10);
    const departureTime=new Date(date+'T08:00:00+06:00');
    await Trip.create({operatorId:op!._id,vesselId:boat._id,routeId:route._id,departureTime,arrivalTime:new Date(+departureTime+150*60000),pricePerSeat:1200,totalSeats:20});
  }
}
