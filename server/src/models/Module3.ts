import mongoose, { Schema, Document } from 'mongoose';

export interface IAlertPreference extends Document {
  userId: mongoose.Types.ObjectId;
  webPush: boolean;
  telegram: boolean;
  telegramChatId: string;
  language: 'en' | 'bn';
  updatedAt: Date;
}

const alertPreferenceSchema = new Schema<IAlertPreference>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    webPush: { type: Boolean, default: false },
    telegram: { type: Boolean, default: false },
    telegramChatId: { type: String, trim: true, default: '' },
    language: { type: String, enum: ['en', 'bn'], default: 'en' },
  },
  { timestamps: true }
);

export interface ISavedTrip extends Document {
  userId: mongoose.Types.ObjectId;
  routeId: string;
  fromCode: string;
  toCode: string;
  date: string;
  time: string;
  latestForecast: Record<string, unknown>;
  savedAt: Date;
}

const savedTripSchema = new Schema<ISavedTrip>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    routeId: { type: String, required: true },
    fromCode: { type: String, required: true },
    toCode: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    latestForecast: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);
savedTripSchema.index({ userId: 1, routeId: 1, date: 1, time: 1 }, { unique: true });

export interface ISosEvent extends Document {
  userId: mongoose.Types.ObjectId;
  lat: number;
  lon: number;
  accuracyM: number;
  emergencyContacts: string[];
  status: 'queued' | 'sent';
  sentAt?: Date;
  createdAt: Date;
}

const sosEventSchema = new Schema<ISosEvent>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lat: { type: Number, required: true },
    lon: { type: Number, required: true },
    accuracyM: { type: Number, default: 0 },
    emergencyContacts: { type: [String], default: [] },
    status: { type: String, enum: ['queued', 'sent'], default: 'queued' },
    sentAt: { type: Date },
  },
  { timestamps: true }
);

export const AlertPreference = mongoose.model<IAlertPreference>('AlertPreference', alertPreferenceSchema);
export const SavedTrip = mongoose.model<ISavedTrip>('SavedTrip', savedTripSchema);
export const SosEvent = mongoose.model<ISosEvent>('SosEvent', sosEventSchema);
