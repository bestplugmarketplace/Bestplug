import mongoose, { Schema, Document, Model } from 'mongoose';

// A service that is paused for a few minutes because its upstream provider
// ran out of balance (lib/providerCooldown.ts).
export interface IProviderCooldown extends Document {
  key: string;
  until: Date;
  reason?: string;
}

const ProviderCooldownSchema = new Schema<IProviderCooldown>(
  {
    key: { type: String, required: true, unique: true },
    until: { type: Date, required: true },
    reason: { type: String },
  },
  { timestamps: true },
);

export default (mongoose.models.ProviderCooldown as Model<IProviderCooldown>) ||
  mongoose.model<IProviderCooldown>('ProviderCooldown', ProviderCooldownSchema);
