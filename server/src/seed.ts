/**
 * Seed script: run once to load real ports, routes, operators, vessels, and trips.
 * Usage: npx tsx src/seed.ts
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import Port from './models/Port';
import Route from './models/Route';
import Operator from './models/Operator';
import Vessel from './models/Vessel';
import Trip from './models/Trip';
import User from './models/User';
import bcrypt from 'bcryptjs';

const MONGO_URI = process.env['MONGO_URI'] ?? '';

async function seed() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  // Clear existing seed data
  await Promise.all([
    Port.deleteMany({}),
    Route.deleteMany({}),
    Vessel.deleteMany({}),
    Trip.deleteMany({}),
  ]);

  // ── Ports ───────────────────────────────────────────────────────────────────
  const ports = await Port.insertMany([
    { code: 'TEKNAF',   name: 'Teknaf',           nameBn: 'টেকনাফ',          lat: 20.8641, lon: 92.3062, district: 'Cox\'s Bazar' },
    { code: 'STMARTIN', name: "Saint Martin's",   nameBn: 'সেন্ট মার্টিন',   lat: 20.6283, lon: 92.3220, district: 'Cox\'s Bazar' },
    { code: 'CHITTAGONG',name: 'Chattogram',       nameBn: 'চট্টগ্রাম',       lat: 22.3569, lon: 91.7832, district: 'Chattogram' },
    { code: 'CHANDPUR', name: 'Chandpur',          nameBn: 'চাঁদপুর',         lat: 23.2305, lon: 90.6600, district: 'Chandpur' },
    { code: 'BARISAL',  name: 'Barishal',          nameBn: 'বরিশাল',          lat: 22.7010, lon: 90.3534, district: 'Barishal' },
    { code: 'DHAKA',    name: 'Dhaka (Sadarghat)', nameBn: 'ঢাকা (সদরঘাট)',   lat: 23.7161, lon: 90.4017, district: 'Dhaka' },
    { code: 'KAPTAI',   name: 'Kaptai',            nameBn: 'কাপ্তাই',         lat: 22.4987, lon: 92.2232, district: 'Rangamati' },
    { code: 'HATIYA',   name: 'Hatiya',            nameBn: 'হাতিয়া',         lat: 22.4800, lon: 91.0900, district: 'Noakhali' },
  ]);

  const portMap = Object.fromEntries(ports.map(p => [p.code, p]));
  console.log(`✅ ${ports.length} ports seeded`);

  // ── Routes ──────────────────────────────────────────────────────────────────
  const routes = await Route.insertMany([
    { routeId: 'r_teknaf_stmartin',    fromPort: portMap['TEKNAF']!._id,    toPort: portMap['STMARTIN']!._id,  distanceKm: 27,  usualDurationMin: 150 },
    { routeId: 'r_chittagong_hatiya',  fromPort: portMap['CHITTAGONG']!._id, toPort: portMap['HATIYA']!._id,   distanceKm: 90,  usualDurationMin: 300 },
    { routeId: 'r_dhaka_barisal',      fromPort: portMap['DHAKA']!._id,     toPort: portMap['BARISAL']!._id,   distanceKm: 190, usualDurationMin: 480 },
    { routeId: 'r_dhaka_chandpur',     fromPort: portMap['DHAKA']!._id,     toPort: portMap['CHANDPUR']!._id,  distanceKm: 95,  usualDurationMin: 180 },
    { routeId: 'r_chittagong_kaptai',  fromPort: portMap['CHITTAGONG']!._id,toPort: portMap['KAPTAI']!._id,    distanceKm: 65,  usualDurationMin: 240 },
  ]);
  console.log(`✅ ${routes.length} routes seeded`);

  // ── Operator user ────────────────────────────────────────────────────────────
  let opUser = await User.findOne({ email: 'operator@meghtori.app' });
  if (!opUser) {
    opUser = await User.create({
      name: 'Blue Wave Launch',
      email: 'operator@meghtori.app',
      passwordHash: await bcrypt.hash('operator123', 10),
      role: 'operator',
      language: 'en',
    });
  }

  let operator = await Operator.findOne({ userId: opUser._id });
  if (!operator) {
    operator = await Operator.create({ userId: opUser._id, companyName: 'Blue Wave Launch Co.', verified: true });
  }

  // ── Vessels ──────────────────────────────────────────────────────────────────
  const vessels = await Vessel.insertMany([
    { operatorId: operator._id, name: 'BW-01 Meghna',  capacity: 50, type: 'speedboat' },
    { operatorId: operator._id, name: 'BW-02 Jamuna',  capacity: 80, type: 'launch' },
    { operatorId: operator._id, name: 'BW-03 Padma',   capacity: 60, type: 'speedboat' },
  ]);
  console.log(`✅ ${vessels.length} vessels seeded`);

  // ── Trips (next 7 days) ───────────────────────────────────────────────────────
  const route1 = routes[0]!;  // Teknaf → St. Martin's
  const route2 = routes[2]!;  // Dhaka → Barisal
  const vessel1 = vessels[0]!;
  const vessel2 = vessels[1]!;

  const tripDocs = [];
  for (let d = 0; d < 7; d++) {
    const base = new Date();
    base.setDate(base.getDate() + d);
    base.setHours(0, 0, 0, 0);

    // Teknaf trips: 08:00 and 14:00
    for (const hour of [8, 14]) {
      const dep = new Date(base);
      dep.setHours(hour, 0, 0, 0);
      const arr = new Date(dep.getTime() + route1.usualDurationMin * 60_000);
      tripDocs.push({ vesselId: vessel1._id, routeId: route1._id, operatorId: operator._id, departureTime: dep, arrivalTime: arr, pricePerSeat: 1200, totalSeats: 50 });
    }

    // Dhaka → Barisal: 21:00 (overnight)
    const depD = new Date(base);
    depD.setHours(21, 0, 0, 0);
    const arrD = new Date(depD.getTime() + route2.usualDurationMin * 60_000);
    tripDocs.push({ vesselId: vessel2._id, routeId: route2._id, operatorId: operator._id, departureTime: depD, arrivalTime: arrD, pricePerSeat: 650, totalSeats: 80 });
  }

  await Trip.insertMany(tripDocs);
  console.log(`✅ ${tripDocs.length} trips seeded`);

  // ── Demo traveller ───────────────────────────────────────────────────────────
  const existing = await User.findOne({ email: 'saad@meghtori.app' });
  if (!existing) {
    await User.create({
      name: 'Saad',
      email: 'saad@meghtori.app',
      passwordHash: await bcrypt.hash('password123', 10),
      role: 'traveller',
      language: 'en',
    });
    console.log('✅ Demo traveller: saad@meghtori.app / password123');
  }

  console.log('\n🌊 Seed complete! You can now run: npm run dev');
  await mongoose.disconnect();
}

seed().catch(err => { console.error(err); process.exit(1); });
