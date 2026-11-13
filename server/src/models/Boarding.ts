import mongoose, { Schema, Document } from 'mongoose';

export interface IBoarding extends Document {
  tripId: mongoose.Types.ObjectId;
  operatorId: mongoose.Types.ObjectId;
  capacity: number;
  validTickets: number;
  noTicket: number;
  peopleCounted: number;        // from photo AI
  operatorCount?: number;       // operator manual fix
  status: 'open' | 'closed';
  photoUrl?: string;
}

const BoardingSchema = new Schema<IBoarding>(
  {
    tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, unique: true },
    operatorId: { type: Schema.Types.ObjectId, ref: 'Operator', required: true },
    capacity: { type: Number, required: true },
    validTickets: { type: Number, default: 0 },
    noTicket: { type: Number, default: 0 },
    peopleCounted: { type: Number, default: 0 },
    operatorCount: { type: Number },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    photoUrl: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model<IBoarding>('Boarding', BoardingSchema);
