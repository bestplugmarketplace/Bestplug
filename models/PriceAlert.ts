import mongoose, { Schema, Model } from 'mongoose';

// "Tell me when this gets cheaper": one row per customer per product,
// removed once the alert is sent (lib/priceAlerts.ts).
export interface IPriceAlert {
  userId: mongoose.Types.ObjectId;
  productId: string;
  name: string;
  price: number; // the customer's price when they subscribed
  createdAt: Date;
}

const PriceAlertSchema = new Schema<IPriceAlert>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    productId: { type: String, required: true },
    name: { type: String, required: true, maxlength: 200 },
    price: { type: Number, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
PriceAlertSchema.index({ userId: 1, productId: 1 }, { unique: true });
PriceAlertSchema.index({ productId: 1 });

export default (mongoose.models.PriceAlert as Model<IPriceAlert>) || mongoose.model<IPriceAlert>('PriceAlert', PriceAlertSchema);
