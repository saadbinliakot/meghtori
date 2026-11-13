import mongoose, { Schema, Document } from 'mongoose';

export interface ITicket extends Document {
  bookingId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  tripId: mongoose.Types.ObjectId;
  ticketNo: string;
  seat: string;
  qrToken: string;
  usedAt?: Date;
  status: 'active' | 'used' | 'cancelled';
}

const TicketSchema = new Schema<ITicket>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
    ticketNo: { type: String, required: true, unique: true },
    seat: { type: String, required: true },
    qrToken: { type: String, required: true, unique: true },
    usedAt: { type: Date },
    status: { type: String, enum: ['active', 'used', 'cancelled'], default: 'active' },
  },
  { timestamps: true }
);

export default mongoose.model<ITicket>('Ticket', TicketSchema);
