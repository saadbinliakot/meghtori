import mongoose, { type ClientSession } from 'mongoose';
import { z } from 'zod';
import { parseOrThrow } from '../utils/validate';
import Vessel from '../models/Vessel';
import Trip from '../models/Trip';
import Port from '../models/Port';
import Operator from '../models/Operator';
import RiskCache from '../models/RiskCache';
import { Booking, InventoryLock, OwnedRoute } from './models';
import { randomUUID } from 'node:crypto';

export function fail(message: string, status = 400, code = 'BAD_REQUEST'): never {
  throw Object.assign(new Error(message), { status, code });
}
export const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
export const departure = z.string().datetime({ offset: true }).transform(v => new Date(v));
const boatInput = z.object({ name: z.string().trim().min(2).max(100), type: z.enum(['launch','ferry','speedboat']), capacity: z.coerce.number().int().min(1).max(300) });
const routeInput = z.object({ fromPort: objectId, toPort: objectId, distanceKm: z.coerce.number().positive().max(2000), usualDurationMin: z.coerce.number().int().positive().max(2880) });
const tripInput = z.object({ vesselId: objectId, routeId: objectId, departureTime: departure, arrivalTime: departure, pricePerSeat: z.coerce.number().int().min(10).max(100000), totalSeats: z.coerce.number().int().min(1).max(300) });

export async function locked<T>(work: (s: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      await InventoryLock.updateOne({ _id: 'inventory' }, { $inc: { revision: 1 } }, { session });
      return work(session);
    });
  } finally { await session.endSession(); }
}
export async function operatorId(userId: string) {
  const op = await Operator.findOne({ userId });
  if (!op) fail('Operator profile not found', 403, 'FORBIDDEN');
  return op._id;
}
export function labels(capacity: number) {
  return Array.from({ length: capacity }, (_, i) => String.fromCharCode(65 + Math.floor(i / 4)) + (i % 4 + 1))
    .map((label, i) => i >= 104 ? `S${i + 1}` : label);
}
export function activeFilter(now = new Date()) {
  return { $or: [{ status: { $in: ['confirmed','rescheduled'] as const } }, { status: { $in: ['held','pending_payment'] as const }, expiresAt: { $gt: now } }] };
}
export async function occupied(tripId: string | mongoose.Types.ObjectId, session?: ClientSession) {
  const bookings = await Booking.find({ tripId, ...activeFilter() }).session(session ?? null);
  return new Set(bookings.flatMap(b => b.seats));
}
async function assertNoReservations(tripIds: mongoose.Types.ObjectId[], s: ClientSession) {
  if (await Booking.exists({ tripId: { $in: tripIds }, ...activeFilter() }).session(s)) {
    fail('This listing has active reservations. Wait for holds to expire or resolve paid bookings first.', 409, 'ACTIVE_BOOKINGS');
  }
}
export async function dashboard(userId: string, admin: boolean) {
  const owner = admin ? {} : { operatorId: await operatorId(userId) };
  const routeOwner = admin ? {} : { ownerId: owner.operatorId };
  const [boats, routes, trips, ports] = await Promise.all([
    Vessel.find(owner).populate('operatorId', 'companyName'),
    OwnedRoute.find({ ...routeOwner, active: true }).populate('fromPort toPort'),
    Trip.find({ ...owner, status: { $ne: 'cancelled' } }).sort({departureTime:1}).populate('routeId vesselId'),
    Port.find().sort({ name: 1 }),
  ]);
  return { boats, routes, trips, ports };
}
export async function changeBoat(userId: string, id: string | undefined, body: unknown, remove = false, admin = false) {
  const op = admin ? undefined : await operatorId(userId);
  const data = remove ? undefined : parseOrThrow(boatInput, body);
  return locked(async s => {
    if (!id) return (await Vessel.create([{ ...data!, operatorId: op }], { session: s }))[0];
    const boat = await Vessel.findOne({ _id: id, ...(admin ? {} : { operatorId: op }) }).session(s);
    if (!boat) fail('Boat not found', 404, 'NOT_FOUND');
    const trips = await Trip.find({ vesselId: boat._id, status: { $ne: 'cancelled' }, departureTime: { $gt: new Date() } }).session(s);
    if (remove) {
      if (!admin) await assertNoReservations(trips.map(t => t._id), s);
      // Admin moderation removes all future listings and triggers full refunds for paid bookings.
      await Trip.updateMany({ _id: { $in: trips.map(t => t._id) } }, { status: 'cancelled' }, { session: s });
      if (admin) {
        await Booking.updateMany({ tripId: { $in: trips.map(t => t._id) }, status: { $in: ['confirmed','rescheduled'] } }, { status: 'refund_pending', tickets: [], refundNote: 'Boat listing removed by admin' }, { session: s });
        await Booking.updateMany({ tripId: { $in: trips.map(t => t._id) }, status: { $in: ['held','pending_payment'] } }, { status: 'cancelled' }, { session: s });
      }
      await boat.deleteOne({ session: s }); return { removed: true };
    }
    if (trips.some(t => t.totalSeats > data!.capacity)) fail('Capacity is lower than an existing schedule capacity.', 409);
    Object.assign(boat, data); return boat.save({ session: s });
  });
}
export async function changeRoute(userId: string, id: string | undefined, body: unknown, remove = false) {
  const ownerId = await operatorId(userId);
  const data = remove ? undefined : parseOrThrow(routeInput, body);
  return locked(async s => {
    if (data) {
      if (data.fromPort === data.toPort) fail('Departure and destination ports must differ');
      if (await Port.countDocuments({ _id: { $in: [data.fromPort,data.toPort] } }).session(s) !== 2) fail('Unknown port');
    }
    if (!id) return (await OwnedRoute.create([{ ...data!, routeId: 'r_team_' + randomUUID(), ownerId, active: true }], { session: s }))[0];
    const route = await OwnedRoute.findOne({ _id: id, ownerId, active: true }).session(s);
    if (!route) fail('Route not found', 404, 'NOT_FOUND');
    const trips = await Trip.find({ routeId: route._id, status: { $ne:'cancelled' }, departureTime: { $gt:new Date() } }).session(s);
    if (trips.length) fail('Remove future schedules before changing or deleting a route.', 409);
    if (remove) route.active = false;
    else {
      route.set(data!);
      await RiskCache.deleteMany({ routeId: route.routeId }).session(s);
    }
    return route.save({ session: s });
  });
}
export async function changeTrip(userId: string, id: string | undefined, body: unknown, remove = false) {
  const op = await operatorId(userId);
  const data = remove ? undefined : parseOrThrow(tripInput, body);
  return locked(async s => {
    const trip = id ? await Trip.findOne({ _id: id, operatorId: op, status: { $ne:'cancelled' } }).session(s) : null;
    if (id && !trip) fail('Schedule not found', 404, 'NOT_FOUND');
    if (trip) {
      if (trip.departureTime <= new Date()) fail('Past schedules cannot be changed', 409);
      await assertNoReservations([trip._id], s);
      if (remove) { trip.status = 'cancelled'; await trip.save({ session: s }); return { removed: true }; }
    }
    const d = data!;
    if (d.departureTime <= new Date() || d.arrivalTime <= d.departureTime) fail('Departure must be in the future and arrival after departure');
    const boat = await Vessel.findOne({ _id: d.vesselId, operatorId: op }).session(s);
    const route = await OwnedRoute.findOne({ _id: d.routeId, ownerId: op, active: true }).session(s);
    if (!boat || !route) fail('Choose your own boat and active route', 403);
    if (d.totalSeats > boat.capacity) fail('Schedule capacity exceeds boat capacity');
    if (await Trip.exists({ vesselId: boat._id, _id: { $ne: trip?._id ?? new mongoose.Types.ObjectId() }, status: { $ne:'cancelled' }, departureTime: { $lt:d.arrivalTime }, arrivalTime: { $gt:d.departureTime } }).session(s)) fail('Boat already has an overlapping schedule', 409);
    if (trip) { trip.set(d); return trip.save({ session: s }); }
    return (await Trip.create([{ ...d, operatorId: op }], { session:s }))[0];
  });
}
export async function searchTrips(from: string, to: string, date: string) {
  const start = new Date(date + 'T00:00:00+06:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(+start)) fail('Choose a valid travel date');
  const routes = await OwnedRoute.find({ active: true, fromPort: from, toPort: to });
  const trips = await Trip.find({ routeId: { $in: routes.map(r => r._id) }, status: 'scheduled', departureTime: { $gte: new Date(Math.max(+start,Date.now())), $lt: new Date(+start + 86400000) } }).sort({ departureTime:1 }).populate('vesselId operatorId routeId');
  return Promise.all(trips.filter(t => t.vesselId).map(async t => ({ ...t.toObject(), available: t.totalSeats - (await occupied(t._id)).size })));
}
export async function seatMap(id: string) {
  const trip = await Trip.findOne({ _id:id, status:'scheduled', departureTime: { $gt:new Date() } }).populate('vesselId operatorId routeId');
  if (!trip || !trip.vesselId) fail('Trip no longer available',404,'NOT_FOUND');
  const booked = await occupied(id);
  return { trip, seats: labels(trip.totalSeats).map(label => ({ label, available: !booked.has(label) })) };
}
