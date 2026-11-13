import mongoose, { Schema, Document } from 'mongoose';

export interface IPenalty extends Document {
  boardingId: mongoose.Types.ObjectId;
  tripId: mongoose.Types.ObjectId;
  fareEach: number;
  penaltyEach: number;
  totalDue: number;
  paymentId?: mongoose.Types.ObjectId;
  status: 'pending' | 'paid';
}

const PenaltySchema = new Schema<IPenalty>(
  {
    boardingId: { type: Schema.Types.ObjectId, ref: 'Boarding', required: true },
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
    fareEach: { type: Number, required: true },
    penaltyEach: { type: Number, required: true },
    totalDue: { type: Number, required: true },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
  },
  { timestamps: true }
);

export default mongoose.model<IPenalty>('Penalty', PenaltySchema);
