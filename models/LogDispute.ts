import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ILogDisputeReply {
  sender: 'user' | 'admin';
  message: string;
  createdAt: Date;
}

export interface ILogDispute extends Document {
  userId: mongoose.Types.ObjectId;
  transactionId: mongoose.Types.ObjectId;
  productName: string;
  description: string;
  // Up to a few screenshots showing the actual problem (e.g. a login
  // error, a "account suspended" message) - stored as base64 data URIs,
  // same pattern as Ticket.ts's attachmentUrl, just an array here since a
  // bad-log report often needs more than one screenshot to show the issue.
  images: string[];
  status: 'pending' | 'resolved' | 'rejected';
  replies: ILogDisputeReply[];
  adminUnread: boolean;
  userUnread: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const LogDisputeReplySchema = new Schema<ILogDisputeReply>(
  {
    sender: { type: String, enum: ['user', 'admin'], required: true },
    message: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const LogDisputeSchema: Schema<ILogDispute> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true },
    productName: { type: String, required: true },
    description: { type: String, required: true },
    images: { type: [String], default: [] },
    // "pending" = awaiting your review, "resolved" = you fixed it
    // (refund/replacement/etc, handled manually), "rejected" = you
    // reviewed and declined it - kept simple since the actual
    // resolution (refund, new credentials, etc) still happens manually,
    // this is just the reporting/tracking layer HStora's API can't do.
    status: { type: String, enum: ['pending', 'resolved', 'rejected'], default: 'pending' },
    replies: { type: [LogDisputeReplySchema], default: [] },
    adminUnread: { type: Boolean, default: true },
    userUnread: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default (mongoose.models.LogDispute as Model<ILogDispute>) || mongoose.model<ILogDispute>('LogDispute', LogDisputeSchema);
