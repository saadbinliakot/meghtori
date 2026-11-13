import mongoose, { Schema, Document } from 'mongoose';

export interface IScan extends Document {
  boardingId: mongoose.Types.ObjectId;
  ticketId?: mongoose.Types.ObjectId;
  qrToken: string;
  result: 'valid' | 'already_used' | 'invalid';
  scannedAt: Date;
}

const ScanSchema = new Schema<IScan>({
  boardingId: { type: Schema.Types.ObjectId, ref: 'Boarding', required: true },
  ticketId: { type: Schema.Types.ObjectId, ref: 'Ticket' },
  qrToken: { type: String, required: true },
  result: { type: String, enum: ['valid', 'already_used', 'invalid'], required: true },
  scannedAt: { type: Date, default: Date.now },
});

export default mongoose.model<IScan>('Scan', ScanSchema);
