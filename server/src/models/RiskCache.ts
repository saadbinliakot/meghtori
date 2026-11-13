import mongoose, { Schema, Document } from 'mongoose';

export interface IRiskCache extends Document {
  routeId: string;
  date: string;      // YYYY-MM-DD
  time?: string;     // HH:MM  (undefined = day-level)
  data: Record<string, unknown>;
  expiresAt: Date;
}

const RiskCacheSchema = new Schema<IRiskCache>({
  routeId: { type: String, required: true },
  date: { type: String, required: true },
  time: { type: String },
  data: { type: Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, required: true },
});

RiskCacheSchema.index({ routeId: 1, date: 1, time: 1 }, { unique: true });
RiskCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model<IRiskCache>('RiskCache', RiskCacheSchema);
