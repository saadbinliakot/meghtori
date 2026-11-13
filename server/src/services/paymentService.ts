import Payment from '../models/Payment';
import Booking from '../models/Booking';
import { confirmPayment } from './bookingService';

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
    throw new Error('Invalid payment status');
  }
  await confirmPayment(tran_id ?? '', val_id ?? '');
  return { confirmed: true };
}

export async function handleFail(body: Record<string, string>) {
  const payment = await Payment.findOne({ refId: body['tran_id'] });
  if (payment) await Payment.findByIdAndUpdate(payment._id, { status: 'failed' });
  return { failed: true };
}

export async function handleCancel(body: Record<string, string>) {
  const payment = await Payment.findOne({ refId: body['tran_id'] });
  if (payment) await Payment.findByIdAndUpdate(payment._id, { status: 'cancelled' });
  return { cancelled: true };
}

export async function handleIPN(body: Record<string, string>) {
  // Validate with SSLCommerz
  const { tran_id, val_id, status } = body;
  if (status === 'VALID' || status === 'VALIDATED') {
    await confirmPayment(tran_id ?? '', val_id ?? '');
  }
  return { received: true };
}
