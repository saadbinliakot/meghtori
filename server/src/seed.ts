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
import RiskCache from './models/RiskCache';
import bcrypt from 'bcryptjs';

const MONGO_URI = process.env['MONGO_URI'] ?? '';

type Coord = [number, number];

// River / coastal channel waypoints traced over Bangladesh waterways
const WATER_PATHS: Record<string, Coord[]> = {
  r_teknaf_stmartin: [
    [20.8641, 92.3062], [20.8447, 92.3195], [20.76, 92.3415],
    [20.6675, 92.3415], [20.6283, 92.322],
  ],
  r_chittagong_hatiya: [
    [22.295, 91.805], [22.2954, 91.7976], [22.2827, 91.7976],
    [22.2751, 91.8196], [22.2573, 91.8333], [22.2243, 91.8004],
    [22.3412, 91.674], [22.3437, 91.1769], [22.3767, 91.1412], [22.36, 91.12],
  ],
  r_dhaka_barisal: [
    [23.704, 90.408], [23.6458, 90.4683], [23.6382, 90.471], [23.6282, 90.4518],
    [23.6156, 90.4518], [23.5929, 90.4765], [23.5678, 90.5095], [23.5678, 90.5672],
    [23.5552, 90.5782], [23.5149, 90.5782], [23.5048, 90.5891], [23.2603, 90.5974],
    [23.23, 90.6139], [23.0962, 90.6194], [23.0254, 90.6084], [23.0102, 90.5919],
    [22.9217, 90.5891], [22.8914, 90.5562], [22.8863, 90.5205], [22.8483, 90.4793],
    [22.8205, 90.4765], [22.8028, 90.4491], [22.7774, 90.4491], [22.7572, 90.4298],
    [22.7319, 90.4353], [22.7217, 90.4134], [22.742, 90.3941], [22.695, 90.376],
  ],
  r_dhaka_chandpur: [
    [23.704, 90.408], [23.6458, 90.4683], [23.6382, 90.471], [23.6282, 90.4518],
    [23.6156, 90.4518], [23.5929, 90.4765], [23.5678, 90.5095], [23.5678, 90.5672],
    [23.5552, 90.5782], [23.5149, 90.5782], [23.5048, 90.5891], [23.3612, 90.5891],
    [23.3032, 90.6001], [23.229, 90.642],
  ],
  r_barisal_chandpur: [
    [22.695, 90.376], [22.742, 90.3941], [22.7217, 90.4134], [22.7319, 90.4353],
    [22.7547, 90.4298], [22.7724, 90.4491], [22.8028, 90.4491], [22.8205, 90.4765],
    [22.8407, 90.4793], [22.8711, 90.504], [22.9015, 90.537], [22.904, 90.5672],
    [22.9217, 90.5891], [23.0102, 90.5919], [23.0254, 90.6084], [23.1037, 90.6221],
    [23.1921, 90.6221], [23.229, 90.642],
  ],
  r_dhaka_hatiya: [
    [23.704, 90.408], [23.6458, 90.4683], [23.6382, 90.471], [23.6257, 90.4518],
    [23.5929, 90.4765], [23.5678, 90.5095], [23.5678, 90.5672], [23.5552, 90.5782],
    [23.3839, 90.6001], [23.3032, 90.6001], [23.2552, 90.6303], [23.0001, 90.6386],
    [22.7977, 90.7759], [22.7597, 90.7841], [22.6761, 90.8363], [22.4021, 91.1302],
    [22.3742, 91.1357], [22.36, 91.12],
  ],
  r_chittagong_kaptai: [
    [22.295, 91.805], [22.3005, 91.8004], [22.3183, 91.8196], [22.3259, 91.8498],
    [22.3437, 91.8718], [22.3666, 91.8855], [22.3971, 91.8883], [22.4148, 91.9102],
    [22.4225, 91.9322], [22.4148, 92.0036], [22.458, 92.0338], [22.4504, 92.1025],
    [22.4758, 92.1437], [22.4961, 92.1355], [22.5088, 92.1492], [22.4935, 92.1849],
    [22.4987, 92.2232],
  ],
};

function toWaypoints(coords: Coord[], reverse = false) {
  const list = reverse ? [...coords].reverse() : coords;
  return list.map(([lat, lon]) => ({ lat, lon }));
}

async function seed() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  // Clear existing seed data & stale risk cache
  await Promise.all([
    Port.deleteMany({}),
    Route.deleteMany({}),
    Vessel.deleteMany({}),
    Trip.deleteMany({}),
    RiskCache.deleteMany({}),
  ]);

  // ── Ports (terminal / ghat coordinates) ─────────────────────────────────────
  const ports = await Port.insertMany([
    { code: 'TEKNAF',     name: 'Teknaf',           nameBn: 'টেকনাফ',        lat: 20.8641, lon: 92.3062, district: "Cox's Bazar" },
    { code: 'STMARTIN',   name: "Saint Martin's",   nameBn: 'সেন্ট মার্টিন', lat: 20.6283, lon: 92.3220, district: "Cox's Bazar" },
    { code: 'CHITTAGONG', name: 'Chattogram',       nameBn: 'চট্টগ্রাম',     lat: 22.2950, lon: 91.8050, district: 'Chattogram' },
    { code: 'CHANDPUR',   name: 'Chandpur',         nameBn: 'চাঁদপুর',       lat: 23.2290, lon: 90.6420, district: 'Chandpur' },
    { code: 'BARISAL',    name: 'Barishal',         nameBn: 'বরিশাল',        lat: 22.6950, lon: 90.3760, district: 'Barishal' },
    { code: 'DHAKA',      name: 'Dhaka (Sadarghat)',nameBn: 'ঢাকা (সদরঘাট)', lat: 23.7040, lon: 90.4080, district: 'Dhaka' },
    { code: 'KAPTAI',     name: 'Kaptai',           nameBn: 'কাপ্তাই',       lat: 22.4987, lon: 92.2232, district: 'Rangamati' },
    { code: 'HATIYA',     name: 'Hatiya',           nameBn: 'হাতিয়া',       lat: 22.3600, lon: 91.1200, district: 'Noakhali' },
  ]);

  const portMap = Object.fromEntries(ports.map(p => [p.code, p]));
  console.log(`✅ ${ports.length} ports seeded`);

  // ── Routes (both directions with river/channel waypoints) ───────────────────
  const routeSpecs: [string, string, string, number, number, string, boolean][] = [
    ['r_teknaf_stmartin',   'TEKNAF',     'STMARTIN',   27,  150, 'r_teknaf_stmartin',   false],
    ['r_stmartin_teknaf',   'STMARTIN',   'TEKNAF',     27,  150, 'r_teknaf_stmartin',   true],
    ['r_chittagong_hatiya', 'CHITTAGONG', 'HATIYA',     90,  300, 'r_chittagong_hatiya', false],
    ['r_hatiya_chittagong', 'HATIYA',     'CHITTAGONG', 90,  300, 'r_chittagong_hatiya', true],
    ['r_dhaka_barisal',     'DHAKA',      'BARISAL',    142, 480, 'r_dhaka_barisal',     false],
    ['r_barisal_dhaka',     'BARISAL',    'DHAKA',      142, 480, 'r_dhaka_barisal',     true],
    ['r_dhaka_chandpur',    'DHAKA',      'CHANDPUR',   67,  180, 'r_dhaka_chandpur',    false],
    ['r_chandpur_dhaka',    'CHANDPUR',   'DHAKA',      67,  180, 'r_dhaka_chandpur',    true],
    ['r_chittagong_kaptai', 'CHITTAGONG', 'KAPTAI',     59,  240, 'r_chittagong_kaptai', false],
    ['r_kaptai_chittagong', 'KAPTAI',     'CHITTAGONG', 59,  240, 'r_chittagong_kaptai', true],
    ['r_barisal_chandpur',  'BARISAL',    'CHANDPUR',   76,  210, 'r_barisal_chandpur',  false],
    ['r_chandpur_barisal',  'CHANDPUR',   'BARISAL',    76,  210, 'r_barisal_chandpur',  true],
    ['r_dhaka_hatiya',      'DHAKA',      'HATIYA',     181, 600, 'r_dhaka_hatiya',      false],
    ['r_hatiya_dhaka',      'HATIYA',     'DHAKA',      181, 600, 'r_dhaka_hatiya',      true],
  ];

  const routes = await Route.insertMany(
    routeSpecs.map(([routeId, from, to, distanceKm, usualDurationMin, pathKey, rev]) => ({
      routeId,
      fromPort: portMap[from]!._id,
      toPort: portMap[to]!._id,
      distanceKm,
      usualDurationMin,
      waypoints: toWaypoints(WATER_PATHS[pathKey] ?? [], rev),
    }))
  );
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
    { operatorId: operator._id, name: 'BW-01 Meghna',     capacity: 50, type: 'speedboat' },
    { operatorId: operator._id, name: 'BW-02 Jamuna',     capacity: 80, type: 'launch' },
    { operatorId: operator._id, name: 'BW-03 Padma',      capacity: 60, type: 'speedboat' },
    { operatorId: operator._id, name: 'BW-04 Karnaphuli', capacity: 45, type: 'ferry' },
    { operatorId: operator._id, name: 'BW-05 Sundarban',  capacity: 70, type: 'launch' },
  ]);
  console.log(`✅ ${vessels.length} vessels seeded`);

  // ── Trips (next 7 days, spreading fleet across Bangladesh ports) ───────────────
  const routeTeknaf = routes[0]!;     // Teknaf → St. Martin's
  const routeChittagong = routes[2]!; // Chattogram → Hatiya
  const routeDhaka = routes[4]!;      // Dhaka → Barishal
  const routeKaptai = routes[9]!;     // Kaptai → Chattogram
  const routeBarisal = routes[10]!;   // Barishal → Chandpur

  const [vessel1, vessel2, vessel3, vessel4, vessel5] = vessels;

  const scheduleSpecs: [typeof vessel1, typeof routeTeknaf, number, number][] = [
    [vessel1!, routeTeknaf,     8,  1200],
    [vessel1!, routeTeknaf,     14, 1200],
    [vessel2!, routeDhaka,      21, 650],
    [vessel3!, routeChittagong, 10, 850],
    [vessel4!, routeKaptai,     11, 500],
    [vessel5!, routeBarisal,    9,  550],
  ];

  const tripDocs = [];
  for (let d = 0; d < 7; d++) {
    const base = new Date();
    base.setDate(base.getDate() + d);
    base.setHours(0, 0, 0, 0);

    for (const [vessel, route, hour, pricePerSeat] of scheduleSpecs) {
      const dep = new Date(base);
      dep.setHours(hour, 0, 0, 0);
      const arr = new Date(dep.getTime() + route.usualDurationMin * 60_000);
      tripDocs.push({
        vesselId: vessel._id,
        routeId: route._id,
        operatorId: operator._id,
        departureTime: dep,
        arrivalTime: arr,
        pricePerSeat,
        totalSeats: vessel.capacity,
      });
    }
  }

  await Trip.insertMany(tripDocs);
  console.log(`✅ ${tripDocs.length} trips seeded`);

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
