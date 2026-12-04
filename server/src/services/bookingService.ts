import SeatHold from '../models/SeatHold';
import Booking from '../models/Booking';
import Ticket from '../models/Ticket';
import Trip from '../models/Trip';
import Payment from '../models/Payment';
import '../models/Route'; // register Route model for Trip.populate nested routeId
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';

const SERVICE_FEE_RATE = 0.025;   // 2.5%
const GUARANTEE_FLAT = 20;         // BDT per seat

export async function quoteBooking(holdId: string, userId: string, includesGuarantee: boolean) {
  const hold = await SeatHold.findById(holdId);
  if (!hold || hold.userId.toString() !== userId) {
    throw Object.assign(new Error('Hold not found'), { status: 404, code: 'NOT_FOUND' });
  }
  if (hold.expiresAt < new Date()) {
    throw Object.assign(new Error('Hold expired'), { status: 409, code: 'HOLD_EXPIRED' });
  }

  const trip = await Trip.findById(hold.tripId);
  if (!trip) throw Object.assign(new Error('Trip not found'), { status: 404, code: 'NOT_FOUND' });

  const count = hold.seats.length;
  const subtotal = count * trip.pricePerSeat;
  const serviceFee = Math.round(subtotal * SERVICE_FEE_RATE);
  const guarantee = includesGuarantee ? GUARANTEE_FLAT * count : 0;
  const total = subtotal + serviceFee + guarantee;

  return {
    tickets: { count, unitPrice: trip.pricePerSeat, subtotal },
    serviceFee, guarantee, total, currency: 'BDT',
  };
}

export async function createBooking(holdId: string, userId: string, includesGuarantee: boolean) {
  const hold = await SeatHold.findById(holdId);
  if (!hold || hold.userId.toString() !== userId) {
    throw Object.assign(new Error('Hold not found'), { status: 404, code: 'NOT_FOUND' });
  }
  if (hold.expiresAt < new Date()) {
    throw Object.assign(new Error('Hold expired'), { status: 409, code: 'HOLD_EXPIRED' });
  }

  const trip = await Trip.findById(hold.tripId);
  if (!trip) throw Object.assign(new Error('Trip not found'), { status: 404, code: 'NOT_FOUND' });

  const count = hold.seats.length;
  const subtotal = count * trip.pricePerSeat;
  const serviceFee = Math.round(subtotal * SERVICE_FEE_RATE);
  const guaranteeAmount = includesGuarantee ? GUARANTEE_FLAT * count : 0;
  const totalAmount = subtotal + serviceFee + guaranteeAmount;

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    // Book seats on trip
    await Trip.findByIdAndUpdate(
      trip._id,
      { $push: { bookedSeats: { $each: hold.seats } } },
      { session }
    );

    const booking = await Booking.create([{
      userId, tripId: trip._id,
      seats: hold.seats,
      totalAmount, serviceFee, guaranteeAmount,
      includesGuarantee, status: 'pending_payment',
    }], { session });

    // Delete hold
    await SeatHold.findByIdAndDelete(holdId, { session });

    await session.commitTransaction();

    // Create payment record and get SSLCommerz URL
    const refId = `PAY-${uuidv4().slice(0, 8).toUpperCase()}`;
    const payment = await Payment.create({
      userId, refId, amount: totalAmount, currency: 'BDT',
      purpose: 'booking', relatedId: booking[0]!._id,
    });

    await Booking.findByIdAndUpdate(booking[0]!._id, { paymentId: payment._id });

    const paymentUrl = await initSSLCommerz(payment, booking[0]!._id.toString(), userId, totalAmount);

    return {
      bookingId: booking[0]!._id,
      status: 'pending_payment',
      paymentUrl,
      refId,
    };
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
}

export async function initSSLCommerz(payment: InstanceType<typeof Payment>, bookingId: string, userId: string, amount: number): Promise<string> {
  const storeId = process.env['SSLCOMMERZ_STORE_ID'];
  const storePass = process.env['SSLCOMMERZ_STORE_PASSWORD'];
  const baseUrl = process.env['SERVER_URL'] ?? 'http://localhost:1052';

  if (!storeId || !storePass) {
    // Dev fallback
    return `${baseUrl}/api/v1/payments/sslcommerz/success?val_id=DEV&tran_id=${payment.refId}&status=VALID`;
  }

  const params = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePass,
    total_amount: amount.toString(),
    currency: 'BDT',
    tran_id: payment.refId,
    success_url: `${baseUrl}/api/v1/payments/sslcommerz/success`,
    fail_url: `${baseUrl}/api/v1/payments/sslcommerz/fail`,
    cancel_url: `${baseUrl}/api/v1/payments/sslcommerz/cancel`,
    ipn_url: `${baseUrl}/api/v1/payments/sslcommerz/ipn`,
    cus_name: 'Meghtori User',
    cus_email: `${userId}@meghtori.app`,
    cus_phone: '01700000000',
    cus_add1: 'Bangladesh',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    shipping_method: 'NO',
    product_name: 'Boat Ticket',
    product_category: 'Travel',
    product_profile: 'travel-vertical',
  });

  const { default: axios } = await import('axios');
  const { data } = await axios.post('https://sandbox.sslcommerz.com/gwprocess/v4/api.php', params.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });

  if (data.status !== 'SUCCESS') throw new Error('SSLCommerz init failed: ' + data.failedreason);
  await Payment.findByIdAndUpdate(payment._id, { gatewayTranId: data.sessionkey });
  return data.GatewayPageURL as string;
}

export async function getMyBookings(userId: string) {
  return Booking.find({ userId })
    .sort({ createdAt: -1 })
    .populate('tripId', 'departureTime arrivalTime pricePerSeat')
    .populate({ path: 'tripId', populate: { path: 'routeId', select: 'routeId' } });
}

export async function getBookingById(bookingId: string, userId: string, role: string) {
  const booking = await Booking.findById(bookingId)
    .populate('tripId')
    .populate('paymentId');
  if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404, code: 'NOT_FOUND' });
  if (role !== 'admin' && booking.userId.toString() !== userId) {
    throw Object.assign(new Error('Forbidden'), { status: 403, code: 'FORBIDDEN' });
  }
  const tickets = await Ticket.find({ bookingId });
  return { booking, tickets };
}

export async function rescheduleBooking(bookingId: string, userId: string, newTripId: string) {
  const booking = await Booking.findById(bookingId);
  if (!booking || booking.userId.toString() !== userId) {
    throw Object.assign(new Error('Booking not found'), { status: 404, code: 'NOT_FOUND' });
  }
  if (!booking.includesGuarantee) {
    throw Object.assign(new Error('No storm guarantee'), { status: 403, code: 'NO_GUARANTEE' });
  }
  if (booking.status !== 'confirmed') {
    throw Object.assign(new Error('Booking not confirmed'), { status: 409, code: 'INVALID_STATUS' });
  }

  await Booking.findByIdAndUpdate(bookingId, {
    status: 'rescheduled', rescheduledToTrip: newTripId,
  });
  return { rescheduled: true, newTripId };
}

export async function refundBooking(bookingId: string, userId: string) {
  const booking = await Booking.findById(bookingId);
  if (!booking || booking.userId.toString() !== userId) {
    throw Object.assign(new Error('Booking not found'), { status: 404, code: 'NOT_FOUND' });
  }
  if (!booking.includesGuarantee) {
    throw Object.assign(new Error('No storm guarantee'), { status: 403, code: 'NO_GUARANTEE' });
  }
  if (booking.status !== 'confirmed') {
    throw Object.assign(new Error('Booking not confirmed'), { status: 409, code: 'INVALID_STATUS' });
  }

  await Booking.findByIdAndUpdate(bookingId, { status: 'refunded' });
  return { refunded: true, amount: booking.totalAmount };
}

// Called after SSLCommerz IPN confirms payment
export async function confirmPayment(tranId: string, valId: string) {
  const payment = await Payment.findOne({ refId: tranId });
  if (!payment) throw Object.assign(new Error('Payment not found: ' + tranId), { status: 404, code: 'NOT_FOUND' });
  if (payment.status === 'paid') return;

  await Payment.findByIdAndUpdate(payment._id, { status: 'paid', gatewayRef: valId });

  if (payment.purpose === 'booking') {
    const booking = await Booking.findOneAndUpdate(
      { _id: payment.relatedId, status: 'pending_payment' },
      { status: 'confirmed' }
    );
    if (booking) {
      await issueTickets(booking._id.toString());
    }
  } else if (payment.purpose === 'penalty') {
    const Penalty = (await import('../models/Penalty')).default;
    await Penalty.findByIdAndUpdate(payment.relatedId, { status: 'paid' });
  }
}

async function issueTickets(bookingId: string) {
  const booking = await Booking.findById(bookingId);
  if (!booking) return;

  const secret = process.env['JWT_SECRET'] ?? 'dev_secret';
  const tickets = booking.seats.map((seat, i) => {
    const ticketNo = `MT-${Date.now()}-${i + 1}`;
    const qrToken = jwt.sign({ ticketNo, seat, bookingId }, secret, { expiresIn: '365d' });
    return { bookingId, userId: booking.userId, tripId: booking.tripId, ticketNo, seat, qrToken };
  });

  await Ticket.insertMany(tickets);
}
