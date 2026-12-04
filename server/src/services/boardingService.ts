import Boarding from '../models/Boarding';
import Scan from '../models/Scan';
import Penalty from '../models/Penalty';
import Ticket from '../models/Ticket';
import Trip from '../models/Trip';
import '../models/User'; // register User model for Ticket.populate nested userId
import '../models/Vessel'; // register Vessel model for Trip.populate('vesselId')
import Payment from '../models/Payment';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';

export async function openBoarding(tripId: string, operatorId: string) {
  const existing = await Boarding.findOne({ tripId });
  if (existing) return existing;

  const trip = await Trip.findById(tripId).populate('vesselId', 'capacity');
  if (!trip) throw Object.assign(new Error('Trip not found'), { status: 404, code: 'NOT_FOUND' });

  const vessel = trip.vesselId as unknown as { capacity: number };
  return Boarding.create({ tripId, operatorId, capacity: vessel.capacity });
}

export async function getBoardingSummary(boardingId: string) {
  const boarding = await Boarding.findById(boardingId);
  if (!boarding) throw Object.assign(new Error('Boarding not found'), { status: 404, code: 'NOT_FOUND' });

  const finalCount = boarding.operatorCount ?? boarding.peopleCounted;
  const pct = boarding.capacity > 0 ? Math.round((finalCount / boarding.capacity) * 100) : 0;
  const level = pct > 100 ? 'danger' : pct > 90 ? 'warning' : 'ok';

  return {
    boardingId,
    capacity: boarding.capacity,
    peopleCounted: boarding.peopleCounted,
    operatorCount: boarding.operatorCount,
    validTickets: boarding.validTickets,
    noTicket: boarding.noTicket,
    capacityPct: pct,
    level,
    status: boarding.status,
  };
}

export async function scanTicket(boardingId: string, qrToken: string) {
  const boarding = await Boarding.findById(boardingId);
  if (!boarding) throw Object.assign(new Error('Boarding not found'), { status: 404, code: 'NOT_FOUND' });

  const secret = process.env['JWT_SECRET'] ?? 'dev_secret';
  let decoded: { ticketNo?: string; seat?: string; bookingId?: string } | null = null;
  try {
    decoded = jwt.verify(qrToken, secret) as { ticketNo?: string; seat?: string; bookingId?: string };
  } catch {
    // Invalid token
    await Scan.create({ boardingId, qrToken, result: 'invalid' });
    await Boarding.findByIdAndUpdate(boardingId, { $inc: { noTicket: 1 } });
    return { result: 'invalid' };
  }

  const ticket = await Ticket.findOne({ qrToken });
  if (!ticket) {
    await Scan.create({ boardingId, qrToken, result: 'invalid' });
    await Boarding.findByIdAndUpdate(boardingId, { $inc: { noTicket: 1 } });
    return { result: 'invalid' };
  }

  if (ticket.status === 'used') {
    await Scan.create({ boardingId, ticketId: ticket._id, qrToken, result: 'already_used' });
    return { result: 'already_used', ticketNo: ticket.ticketNo, seat: ticket.seat };
  }

  await Ticket.findByIdAndUpdate(ticket._id, { status: 'used', usedAt: new Date() });
  await Boarding.findByIdAndUpdate(boardingId, { $inc: { validTickets: 1 } });
  const scan = await Scan.create({ boardingId, ticketId: ticket._id, qrToken, result: 'valid' });
  const validCount = await Scan.countDocuments({ boardingId, result: 'valid' });

  return { result: 'valid', ticketNo: ticket.ticketNo, seat: ticket.seat, validCount };
}

export async function getScans(boardingId: string) {
  return Scan.find({ boardingId }).sort({ scannedAt: -1 }).populate('ticketId', 'ticketNo seat');
}

export async function savePhotoCount(boardingId: string, estimatedCount: number) {
  await Boarding.findByIdAndUpdate(boardingId, { peopleCounted: estimatedCount });
  return { boardingId, estimatedCount };
}

export async function fixCount(boardingId: string, operatorCount: number) {
  await Boarding.findByIdAndUpdate(boardingId, { operatorCount });
  return { boardingId, operatorCount };
}

export async function confirmPenalties(boardingId: string, count: number, fareEach: number, penaltyEach: number) {
  const boarding = await Boarding.findById(boardingId);
  if (!boarding) throw Object.assign(new Error('Boarding not found'), { status: 404, code: 'NOT_FOUND' });

  const penaltyIds: string[] = [];
  for (let i = 0; i < count; i++) {
    const totalDue = fareEach + penaltyEach;
    const p = await Penalty.create({
      boardingId,
      tripId: boarding.tripId,
      fareEach, penaltyEach, totalDue,
    });
    penaltyIds.push(p._id.toString());
  }

  const totalDue = count * (fareEach + penaltyEach);
  const baseUrl = process.env['SERVER_URL'] ?? 'http://localhost:1052';
  const paymentUrl = `${baseUrl}/api/v1/payments/sslcommerz/success?val_id=PENALTY&tran_id=PEN-${uuidv4().slice(0, 6)}&status=VALID`;

  return { penaltyIds, totalDue, paymentUrl };
}

export async function getPenalties(boardingId: string) {
  return Penalty.find({ boardingId }).populate('paymentId');
}

export async function getManifest(boardingId: string) {
  const tickets = await Scan.find({ boardingId, result: 'valid' })
    .populate({ path: 'ticketId', populate: { path: 'userId', select: 'name email' } });
  const penalties = await Penalty.find({ boardingId });

  return {
    boardingId,
    validPassengers: tickets.map(s => ({
      ticketNo: (s.ticketId as unknown as { ticketNo: string })?.ticketNo,
      seat: (s.ticketId as unknown as { seat: string })?.seat,
      user: (s.ticketId as unknown as { userId: { name: string; email: string } })?.userId,
    })),
    penaltyPassengers: penalties,
    total: tickets.length + penalties.length,
  };
}
