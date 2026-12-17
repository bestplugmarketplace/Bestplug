import mongoose, { Schema, Document, Model } from 'mongoose';

// "Notify me when this is back in stock". One row per customer per product.
// The row is deleted once the alert has been sent, so each request produces
// exactly one notification.
export interface IStockAlert extends Document {
  userId: mongoose.Types.ObjectId;
  productId: string; // 'buyacc2_<id>' for provider accounts, a CatalogProduct id for in-house products
  type: 'account' | 'catalog';
  name: string; // product name at the time of the request, for the message
  createdAt: Date;
}

const StockAlertSchema = new Schema<IStockAlert>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    productId: { type: String, required: true },
    type: { type: String, enum: ['account', 'catalog'], required: true },
    name: { type: String, required: true, maxlength: 200 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Declared for documentation and for non-production auto-indexing; production
// has autoIndex off, so uniqueness is enforced by upserting (see lib/stockAlerts.ts).
StockAlertSchema.index({ userId: 1, productId: 1, type: 1 }, { unique: true });
StockAlertSchema.index({ type: 1, productId: 1 });

export default (mongoose.models.StockAlert as Model<IStockAlert>) ||
  mongoose.model<IStockAlert>('StockAlert', StockAlertSchema);
