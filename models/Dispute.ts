import mongoose, { Schema, Document, Model } from 'mongoose';

export type DisputeStatus = 'open' | 'resolved_buyer' | 'resolved_seller';

// One embedded message per chat entry - a dispute's conversation is
// bounded and always read as a whole, so there's no need for a separate
// collection the way support tickets use one for scale reasons.
export interface IDisputeMessage {
  sender: 'buyer' | 'seller' | 'admin';
  senderId: mongoose.Types.ObjectId;
  message: string;
  // True if this message was BLOCKED for containing what looks like
  // contact info - kept as a record (not deleted) so admins reviewing a
  // dispute can see that a violation happened and how many times,
  // without the blocked content actually reaching the other party.
  blocked?: boolean;
  createdAt: Date;
}

export interface IDispute extends Document {
  transactionId: mongoose.Types.ObjectId; // the buyer's account_purchase Transaction
  productId: mongoose.Types.ObjectId;
  buyerId: mongoose.Types.ObjectId;
  sellerId: mongoose.Types.ObjectId;
  reason: string;
  status: DisputeStatus;
  messages: IDisputeMessage[];
  resolvedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  resolutionNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DisputeMessageSchema = new Schema<IDisputeMessage>(
  {
    sender: { type: String, enum: ['buyer', 'seller', 'admin'], required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    message: { type: String, required: true },
    blocked: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const DisputeSchema: Schema<IDispute> = new Schema(
  {
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, unique: true },
    productId: { type: Schema.Types.ObjectId, ref: 'CatalogProduct', required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, required: true },
    status: { type: String, enum: ['open', 'resolved_buyer', 'resolved_seller'], default: 'open', index: true },
    messages: { type: [DisputeMessageSchema], default: [] },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
    resolutionNote: { type: String },
  },
  { timestamps: true }
);

export default (mongoose.models.Dispute as Model<IDispute>) || mongoose.model<IDispute>('Dispute', DisputeSchema);
