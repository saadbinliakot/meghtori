import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: 'traveller' | 'operator' | 'admin';
  language: 'en' | 'bn';
  createdAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['traveller', 'operator', 'admin'], default: 'traveller' },
    language: { type: String, enum: ['en', 'bn'], default: 'en' },
  },
  { timestamps: true }
);

export default mongoose.model<IUser>('User', UserSchema);
