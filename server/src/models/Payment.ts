import mongoose, { Schema, Document } from 'mongoose';

export interface IPayment extends Document {
  userId: mongoose.Types.ObjectId;
  refId: string;           // our internal ref
  gatewayTranId?: string;  // SSLCommerz tran_id
  gatewayRef?: string;     // val_id after IPN
  amount: number;
  currency: string;
  purpose: 'booking' | 'penalty';
  relatedId: mongoose.Types.ObjectId;   // bookingId or penaltyId
  status: 'initiated' | 'paid' | 'failed' | 'cancelled';
}

const PaymentSchema = new Schema<IPayment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    refId: { type: String, required: true, unique: true },
    gatewayTranId: { type: String },
    gatewayRef: { type: String },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'BDT' },
    purpose: { type: String, enum: ['booking', 'penalty'], required: true },
    relatedId: { type: Schema.Types.ObjectId, required: true },
    status: {
      type: String,
      enum: ['initiated', 'paid', 'failed', 'cancelled'],
      default: 'initiated',
    },
  },
  { timestamps: true }
);

export default mongoose.model<IPayment>('Payment', PaymentSchema);
