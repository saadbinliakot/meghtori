import mongoose, { Schema, Document } from 'mongoose';

export interface IRoute extends Document {
  routeId: string;           // e.g. "r_teknaf_stmartin"
  fromPort: mongoose.Types.ObjectId;
  toPort: mongoose.Types.ObjectId;
  distanceKm: number;
  usualDurationMin: number;  // average journey time in minutes
  active: boolean;
}

const RouteSchema = new Schema<IRoute>({
  routeId: { type: String, required: true, unique: true },
  fromPort: { type: Schema.Types.ObjectId, ref: 'Port', required: true },
  toPort: { type: Schema.Types.ObjectId, ref: 'Port', required: true },
  distanceKm: { type: Number, required: true },
  usualDurationMin: { type: Number, required: true },
  active: { type: Boolean, default: true },
});

export default mongoose.model<IRoute>('Route', RouteSchema);
