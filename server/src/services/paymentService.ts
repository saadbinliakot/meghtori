import Payment from '../models/Payment';
import Booking from '../models/Booking';
import Penalty from '../models/Penalty';
import { v4 as uuidv4 } from 'uuid';
import { confirmPayment, initSSLCommerz } from './bookingService';

export async function initPayment(purpose: 'booking' | 'penalty', relatedId: string, userId: string) {
  let amount = 0;

  if (purpose === 'booking') {
    const booking = await Booking.findById(relatedId);
    if (!booking) throw Object.assign(new Error('Booking not found'), { status: 404, code: 'NOT_FOUND' });
    if (booking.userId.toString() !== userId) throw Object.assign(new Error('Forbidden'), { status: 403, code: 'FORBIDDEN' });
    if (booking.status !== 'pending_payment') throw Object.assign(new Error('Booking already processed'), { status: 409, code: 'INVALID_STATUS' });
    amount = booking.totalAmount;
  } else {
    const penalty = await Penalty.findById(relatedId);
    if (!penalty) throw Object.assign(new Error('Penalty not found'), { status: 404, code: 'NOT_FOUND' });
    if (penalty.status !== 'pending') throw Object.assign(new Error('Penalty already paid'), { status: 409, code: 'INVALID_STATUS' });
    amount = penalty.totalDue;
  }

  const refId = `PAY-${uuidv4().slice(0, 8).toUpperCase()}`;
  const payment = await Payment.create({ userId, refId, amount, currency: 'BDT', purpose, relatedId });

  if (purpose === 'booking') await Booking.findByIdAndUpdate(relatedId, { paymentId: payment._id });
  else await Penalty.findByIdAndUpdate(relatedId, { paymentId: payment._id });

  const paymentUrl = await initSSLCommerz(payment, relatedId, userId, amount);
  return { paymentId: payment._id, refId, amount, paymentUrl };
}

export async function getPaymentById(paymentId: string, userId: string, role: string) {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw Object.assign(new Error('Payment not found'), { status: 404, code: 'NOT_FOUND' });
  if (role !== 'admin' && payment.userId.toString() !== userId) {
    throw Object.assign(new Error('Forbidden'), { status: 403, code: 'FORBIDDEN' });
  }
  return payment;
}

export async function handleSuccess(body: Record<string, string>) {
  const { tran_id, val_id, status } = body;
  if (status !== 'VALID' && status !== 'VALIDATED') {
    throw Object.assign(new Error('Invalid payment status'), { status: 400, code: 'INVALID_STATUS' });
  }
  await confirmPayment(tran_id ?? '', val_id ?? '');
  return { confirmed: true };
}

export async function handleFail(body: Record<string, string>) {
  const payment = await Payment.findOne({ refId: body['tran_id'] });
  if (payment && payment.status === 'initiated') {
    await Payment.findByIdAndUpdate(payment._id, { status: 'failed' });
  }
  return { failed: true };
}

export async function handleCancel(body: Record<string, string>) {
  const payment = await Payment.findOne({ refId: body['tran_id'] });
  if (payment && payment.status === 'initiated') {
    await Payment.findByIdAndUpdate(payment._id, { status: 'cancelled' });
  }
  return { cancelled: true };
}

export async function handleIPN(body: Record<string, string>) {
  const { tran_id, val_id, status } = body;
  if (status === 'VALID' || status === 'VALIDATED') {
    await confirmPayment(tran_id ?? '', val_id ?? '');
  }
  return { received: true };
}
