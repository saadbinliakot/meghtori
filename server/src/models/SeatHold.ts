import mongoose, { Schema, Document } from 'mongoose';

export interface ISeatHold extends Document {
  tripId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  seats: string[];
  expiresAt: Date;
}

const SeatHoldSchema = new Schema<ISeatHold>({
  tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  seats: { type: [String], required: true },
  expiresAt: { type: Date, required: true },
});

// TTL index: MongoDB automatically deletes the document after expiresAt
SeatHoldSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model<ISeatHold>('SeatHold', SeatHoldSchema);
