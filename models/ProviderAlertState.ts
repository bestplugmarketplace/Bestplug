import mongoose, { Schema, Model } from 'mongoose';

// Remembers when we last warned about each provider's low balance, so a
// provider that stays low only pings every few hours instead of on every order.
interface IProviderAlertState {
  provider: string;
  lastAlertAt?: Date;
}

const schema = new Schema<IProviderAlertState>({
  provider: { type: String, required: true, unique: true },
  lastAlertAt: { type: Date },
});

const ProviderAlertState =
  (mongoose.models.ProviderAlertState as Model<IProviderAlertState>) ||
  mongoose.model<IProviderAlertState>('ProviderAlertState', schema);
export default ProviderAlertState;
