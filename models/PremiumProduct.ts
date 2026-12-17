import mongoose, { Schema, Document, Model, Types } from 'mongoose';

// An app premium plan or coin top-up sold on /premium and delivered by
// the admin by hand (lib/premium.ts). Prices are our NGN price; a child
// panel's "premium" markup is added on top for its customers.
export interface IPremiumOption {
  _id: Types.ObjectId;
  label: string;
  price: number;
  active: boolean;
}

export interface IPremiumProduct extends Document {
  slug: string;
  app: string;
  icon: string;
  kind: 'premium' | 'coins';
  title: string;
  description?: string;
  recipientLabel: string;
  recipientPlaceholder?: string;
  recipientHelp?: string;
  deliveryTime?: string;
  options: IPremiumOption[];
  /** No fixed price: customers request a quote, which opens a support ticket. */
  quoteOnly: boolean;
  /** Starter-list update already applied to this product (lib/premium.ts). */
  seedVersion?: number;
  active: boolean;
  sort: number;
}

const OptionSchema = new Schema<IPremiumOption>({
  label: { type: String, required: true, trim: true },
  price: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true },
});

const PremiumProductSchema = new Schema<IPremiumProduct>(
  {
    slug: { type: String, required: true, unique: true },
    app: { type: String, required: true, trim: true },
    icon: { type: String, default: '💎' },
    kind: { type: String, enum: ['premium', 'coins'], default: 'premium' },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    recipientLabel: { type: String, default: 'Username' },
    recipientPlaceholder: { type: String },
    recipientHelp: { type: String },
    deliveryTime: { type: String, default: 'Usually within 30 minutes' },
    options: { type: [OptionSchema], default: [] },
    quoteOnly: { type: Boolean, default: false },
    seedVersion: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    sort: { type: Number, default: 100 },
  },
  { timestamps: true },
);

export default (mongoose.models.PremiumProduct as Model<IPremiumProduct>) ||
  mongoose.model<IPremiumProduct>('PremiumProduct', PremiumProductSchema);
