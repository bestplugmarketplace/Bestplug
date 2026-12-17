import mongoose, { Schema, Document, Model } from 'mongoose';

export type RiskFlagType =
  | 'repeated_failed_login'
  | 'disposable_email_signup'
  | 'multi_account_same_ip'
  | 'large_first_deposit'
  | 'rapid_repeated_deposits';

export type RiskFlagSeverity = 'low' | 'medium' | 'high';
export type RiskFlagStatus = 'open' | 'dismissed' | 'actioned';

export interface IRiskFlag extends Document {
  userId: mongoose.Types.ObjectId;
  type: RiskFlagType;
  severity: RiskFlagSeverity;
  reason: string;
  metadata?: Record<string, any>;
  status: RiskFlagStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RiskFlagSchema: Schema<IRiskFlag> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'repeated_failed_login',
        'disposable_email_signup',
        'multi_account_same_ip',
        'large_first_deposit',
        'rapid_repeated_deposits',
      ],
      required: true,
    },
    severity: { type: String, enum: ['low', 'medium', 'high'], required: true },
    reason: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
    // Open flags are what admins actually need to see; dismissed/actioned
    // stay in the collection as a history trail rather than being deleted.
    status: { type: String, enum: ['open', 'dismissed', 'actioned'], default: 'open', index: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

export default (mongoose.models.RiskFlag as Model<IRiskFlag>) ||
  mongoose.model<IRiskFlag>('RiskFlag', RiskFlagSchema);
