import mongoose, { Schema, Document } from 'mongoose';

export interface IOperator extends Document {
  userId: mongoose.Types.ObjectId;
  companyName: string;
  verified: boolean;
}

const OperatorSchema = new Schema<IOperator>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    companyName: { type: String, required: true },
    verified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model<IOperator>('Operator', OperatorSchema);
