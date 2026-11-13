import mongoose, { Schema, Document } from 'mongoose';

export interface ITrip extends Document {
  vesselId: mongoose.Types.ObjectId;
  routeId: mongoose.Types.ObjectId;
  operatorId: mongoose.Types.ObjectId;
  departureTime: Date;
  arrivalTime: Date;
  pricePerSeat: number;      // BDT
  totalSeats: number;
  bookedSeats: string[];     // e.g. ["A1","A2"]
  status: 'scheduled' | 'boarding' | 'departed' | 'cancelled';
}

const TripSchema = new Schema<ITrip>(
  {
    vesselId: { type: Schema.Types.ObjectId, ref: 'Vessel', required: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', required: true },
    operatorId: { type: Schema.Types.ObjectId, ref: 'Operator', required: true },
    departureTime: { type: Date, required: true },
    arrivalTime: { type: Date, required: true },
    pricePerSeat: { type: Number, required: true },
    totalSeats: { type: Number, required: true },
    bookedSeats: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['scheduled', 'boarding', 'departed', 'cancelled'],
      default: 'scheduled',
    },
  },
  { timestamps: true }
);

TripSchema.index({ routeId: 1, departureTime: 1 });

export default mongoose.model<ITrip>('Trip', TripSchema);
