import mongoose, { Schema, Document, Model } from 'mongoose';

export type WithdrawalStatus = 'pending' | 'paid' | 'rejected';

export interface IWithdrawal extends Document {
  userId: mongoose.Types.ObjectId;
  amount: number;
  // Distinguishes which wallet this came out of - marketplace product
  // earnings vs child panel markup earnings are tracked completely
  // separately (see User.seller.walletBalance vs
  // User.panelOwner.walletBalance), so the withdrawal record needs to
  // say which one it's for. Defaults to 'seller' so every EXISTING
  // withdrawal record (all created before panels existed) reads correctly
  // without a migration.
  source: 'seller' | 'panel';
  bankName: string;
  accountNumber: string;
  accountName: string;
  status: WithdrawalStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WithdrawalSchema: Schema<IWithdrawal> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true },
    source: { type: String, enum: ['seller', 'panel'], default: 'seller' },
    // Bank details are captured on the withdrawal itself (not just read
    // from User.seller at payout time) - though the same fields also
    // live on User for convenience pre-filling future requests, if the
    // seller changes their saved bank details later, past withdrawal
    // records still show where THIS specific payout was actually sent.
    bankName: { type: String, required: true },
    accountNumber: { type: String, required: true },
    accountName: { type: String, required: true },
    status: { type: String, enum: ['pending', 'paid', 'rejected'], default: 'pending', index: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    rejectionReason: { type: String },
  },
  { timestamps: true }
);

export default (mongoose.models.Withdrawal as Model<IWithdrawal>) ||
  mongoose.model<IWithdrawal>('Withdrawal', WithdrawalSchema);
