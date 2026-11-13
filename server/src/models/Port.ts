import mongoose, { Schema, Document } from 'mongoose';

export interface IPort extends Document {
  code: string;        // e.g. "TEKNAF"
  name: string;        // e.g. "Teknaf"
  nameBn: string;      // Bengali name
  lat: number;
  lon: number;
  district: string;
}

const PortSchema = new Schema<IPort>({
  code: { type: String, required: true, unique: true, uppercase: true },
  name: { type: String, required: true },
  nameBn: { type: String, required: true },
  lat: { type: Number, required: true },
  lon: { type: Number, required: true },
  district: { type: String, required: true },
});

PortSchema.index({ name: 'text', nameBn: 'text' });

export default mongoose.model<IPort>('Port', PortSchema);
