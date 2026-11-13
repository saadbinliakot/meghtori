import mongoose, { Schema, Document } from 'mongoose';

export interface IBooking extends Document {
  userId: mongoose.Types.ObjectId;
  tripId: mongoose.Types.ObjectId;
  seats: string[];
  totalAmount: number;
  serviceFee: number;
  guaranteeAmount: number;
  includesGuarantee: boolean;
  status: 'pending_payment' | 'confirmed' | 'cancelled' | 'rescheduled' | 'refunded';
  paymentId?: mongoose.Types.ObjectId;
  rescheduledToTrip?: mongoose.Types.ObjectId;
}

const BookingSchema = new Schema<IBooking>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
    seats: { type: [String], required: true },
    totalAmount: { type: Number, required: true },
    serviceFee: { type: Number, required: true },
    guaranteeAmount: { type: Number, default: 0 },
    includesGuarantee: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['pending_payment', 'confirmed', 'cancelled', 'rescheduled', 'refunded'],
      default: 'pending_payment',
    },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    rescheduledToTrip: { type: Schema.Types.ObjectId, ref: 'Trip' },
  },
  { timestamps: true }
);

export default mongoose.model<IBooking>('Booking', BookingSchema);
