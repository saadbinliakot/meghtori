import Trip from '../models/Trip';
import Route from '../models/Route';
import SeatHold from '../models/SeatHold';
import mongoose from 'mongoose';
import '../models/Vessel'; // register Vessel model for Trip.populate('vesselId')
import '../models/Operator'; // register Operator model for Trip.populate('operatorId')

export async function listTrips(routeId: string, date: string, seats: number) {
  const route = await Route.findOne({ routeId });
  if (!route) throw Object.assign(new Error('Route not found'), { status: 404, code: 'ROUTE_NOT_FOUND' });

  const start = new Date(`${date}T00:00:00+06:00`);
  const end = new Date(`${date}T23:59:59+06:00`);

  const trips = await Trip.find({
    routeId: route._id,
    departureTime: { $gte: start, $lte: end },
    status: { $nin: ['cancelled'] },
  })
    .populate('vesselId', 'name capacity type')
    .populate('operatorId', 'companyName verified');

  return trips.map(t => {
    const vessel = t.vesselId as unknown as { capacity: number };
    const avail = t.totalSeats - t.bookedSeats.length;
    return {
      tripId: t._id,
      vessel: t.vesselId,
      operator: t.operatorId,
      departureTime: t.departureTime,
      arrivalTime: t.arrivalTime,
      pricePerSeat: t.pricePerSeat,
      seatsAvailable: avail,
      totalSeats: t.totalSeats,
      status: t.status,
      hasEnoughSeats: avail >= seats,
    };
  });
}

export async function getTripById(id: string) {
  const trip = await Trip.findById(id)
    .populate('vesselId', 'name capacity type')
    .populate('routeId', 'routeId distanceKm usualDurationMin')
    .populate('operatorId', 'companyName verified');
  if (!trip) throw Object.assign(new Error('Trip not found'), { status: 404, code: 'NOT_FOUND' });
  return trip;
}

export async function getSeatMap(tripId: string) {
  const trip = await Trip.findById(tripId);
  if (!trip) throw Object.assign(new Error('Trip not found'), { status: 404, code: 'NOT_FOUND' });

  // Generate a grid of seat labels
  const rows = ['A', 'B', 'C', 'D', 'E'];
  const cols = Math.ceil(trip.totalSeats / rows.length);
  const allSeats: { label: string; status: 'free' | 'taken' | 'held' }[] = [];

  // Also check active holds
  const holds = await SeatHold.find({ tripId, expiresAt: { $gt: new Date() } });
  const heldSeats = holds.flatMap(h => h.seats);

  for (const row of rows) {
    for (let c = 1; c <= cols; c++) {
      const label = `${row}${c}`;
      const taken = trip.bookedSeats.includes(label);
      const held = heldSeats.includes(label);
      allSeats.push({ label, status: taken ? 'taken' : held ? 'held' : 'free' });
      if (allSeats.length >= trip.totalSeats) break;
    }
    if (allSeats.length >= trip.totalSeats) break;
  }

  return { tripId, totalSeats: trip.totalSeats, seats: allSeats };
}

export async function holdSeats(tripId: string, userId: string, seats: string[]) {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    // Atomically check and lock seats
    const trip = await Trip.findOneAndUpdate(
      {
        _id: tripId,
        bookedSeats: { $nin: seats },  // none of the seats are booked
      },
      {},
      { session, returnDocument: 'after' }
    );

    if (!trip) throw Object.assign(new Error(`One or more seats are taken`), { status: 409, code: 'SEAT_TAKEN' });

    // Check no active hold on these seats
    const existingHold = await SeatHold.findOne({
      tripId,
      seats: { $in: seats },
      expiresAt: { $gt: new Date() },
    }).session(session);
    if (existingHold) throw Object.assign(new Error(`Seat is already held`), { status: 409, code: 'SEAT_TAKEN' });

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    const hold = await SeatHold.create([{ tripId, userId, seats, expiresAt }], { session });

    await session.commitTransaction();
    return { holdId: hold[0]!._id, seats, expiresAt };
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
}

export async function releaseHold(holdId: string, userId: string) {
  const hold = await SeatHold.findOneAndDelete({ _id: holdId, userId });
  if (!hold) throw Object.assign(new Error('Hold not found'), { status: 404, code: 'NOT_FOUND' });
  return { released: true };
}
