import mongoose, { Schema } from 'mongoose';
import { type IRoute } from '../models/Route';

const id = Schema.Types.ObjectId;
// Route-compatible fields plus operator ownership; Saad's model stays unchanged.
// Team module models use the project's routes collection.
const routeSchema = new Schema<IRoute & {ownerId: mongoose.Types.ObjectId}>({
  routeId:{type:String,required:true,unique:true},
  ownerId:{type:id,ref:'Operator',required:true},
  fromPort:{type:id,ref:'Port',required:true}, toPort:{type:id,ref:'Port',required:true},
  distanceKm:{type:Number,required:true},usualDurationMin:{type:Number,required:true},
  waypoints:{type:[{lat:Number,lon:Number,_id:false}],default:[]},active:{type:Boolean,default:true}
});
export const OwnedRoute = mongoose.model('TeamRoute',routeSchema,'routes');

export const Booking = mongoose.model('TeamBooking', new Schema({
  userId: { type: id, ref: 'User', required: true },
  tripId: { type: id, ref: 'Trip', required: true },
  originalTripId: { type: id, ref: 'Trip' },
  seats: { type: [String], required: true },
  subtotal: { type: Number, required: true },
  serviceFee: { type: Number, required: true },
  guaranteeFee: { type: Number, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: ['held','pending_payment','confirmed','rescheduled','refund_pending','refunded','cancelled'], required: true },
  expiresAt: { type: Date, required: true },
  tranId: { type: String, unique: true, sparse: true },
  paymentUrl: String, bankTranId: String, valId: String,
  paymentMode: { type: String, enum: ['demo','sandbox'] },
  refundRef: String, refundNote: String, riskScore: Number,
  tickets: [{ seat: String, ticketNo: String, token: String, _id: false }],
}, { timestamps: true }).index({ tripId: 1, status: 1, expiresAt: 1 }).index({ userId: 1, createdAt: -1 }));

// All inventory mutations use this document as a transaction write lock.
// It serializes concurrent read/check/write operations across server processes.
export const InventoryLock = mongoose.model('TeamInventoryLock', new Schema({
  _id: String, revision: { type: Number, default: 0 },
}));
