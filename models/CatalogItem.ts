import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ICatalogItem extends Document {
  productId: mongoose.Types.ObjectId;
  credentials: string;
  previewUrl?: string;
  // Per-unit price override in NGN (before markup) - lets you price a
  // specific unit differently from the rest of the listing (e.g. one
  // account with more followers is worth more than its siblings). When
  // unset, the unit uses the parent CatalogProduct's regular price.
  customPrice?: number;
  status: 'available' | 'sold';
  soldTo?: mongoose.Types.ObjectId;
  soldAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CatalogItemSchema: Schema<ICatalogItem> = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'CatalogProduct', required: true, index: true },
    // Freeform text set by the admin - e.g. "email:pass" or a longer blob
    // with multiple fields. Delivered to the buyer exactly as entered.
    credentials: { type: String, required: true },
    // Optional per-unit preview link (e.g. a screenshot proving this
    // specific account's follower count/appearance) - shown to
    // customers BEFORE they pick this unit to buy, never after, and
    // never alongside the credentials field itself.
    previewUrl: { type: String, default: '' },
    customPrice: { type: Number, min: 0 },
    status: { type: String, enum: ['available', 'sold'], default: 'available', index: true },
    soldTo: { type: Schema.Types.ObjectId, ref: 'User' },
    soldAt: { type: Date },
  },
  { timestamps: true }
);

export default (mongoose.models.CatalogItem as Model<ICatalogItem>) ||
  mongoose.model<ICatalogItem>('CatalogItem', CatalogItemSchema);
