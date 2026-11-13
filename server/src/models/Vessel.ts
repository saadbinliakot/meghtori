import mongoose, { Schema, Document } from 'mongoose';

export interface IVessel extends Document {
  operatorId: mongoose.Types.ObjectId;
  name: string;
  capacity: number;
  type: string;    // e.g. "speedboat", "launch"
}

const VesselSchema = new Schema<IVessel>({
  operatorId: { type: Schema.Types.ObjectId, ref: 'Operator', required: true },
  name: { type: String, required: true },
  capacity: { type: Number, required: true },
  type: { type: String, default: 'launch' },
});

export default mongoose.model<IVessel>('Vessel', VesselSchema);
