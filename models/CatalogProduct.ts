import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ICatalogProduct extends Document {
  name: string;
  category: string;
  price: number;
  description?: string;
  instructions?: string;
  // Optional preview image shown on the product card BEFORE purchase -
  // e.g. a screenshot of the actual tool for a "Working Tools" listing.
  // Stored as a base64 data URI (same approach as ticket attachments),
  // no external file storage needed.
  imageUrl?: string;
  // 'digital' (default) = instantly delivered via CatalogItem rows
  // (credentials/files/links), exactly how every existing product
  // already works - completely unaffected by this change. 'physical'
  // = a real-world item shipped to the buyer - no CatalogItem rows at
  // all, stock is just a quantity count (physicalStock below), and
  // checkout/release behave differently (see app/api/catalog/buy and
  // lib/releaseEarnings.ts).
  productType: 'digital' | 'physical';
  // Only meaningful when productType is 'physical' - a plain quantity
  // count instead of individually-tracked CatalogItem rows, since a
  // physical item doesn't have per-unit "credentials" the way a digital
  // account/log does.
  physicalStock?: number;
  // Absent/undefined = your own inventory, exactly as today, completely
  // untouched by this change. Only set when a seller lists their own
  // item through the marketplace - checkout splits revenue between the
  // seller's earnings and your platform commission instead of it all
  // going to you, same purchase flow either way.
  sellerId?: mongoose.Types.ObjectId;
  active: boolean;
  // Only meaningful when sellerId is set - your own catalog products are
  // never subject to review (default 'approved', see the schema below).
  // A seller's brand-new listing starts 'pending' and is invisible on
  // /marketplace and unpurchasable until an admin approves it - this is
  // the actual quality/anti-scam gate, not just the 24h fund hold.
  approvalStatus: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CatalogProductSchema: Schema<ICatalogProduct> = new Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    // Admin sets the final selling price directly - there's no separate
    // markup layer applied on top of this.
    price: { type: Number, required: true, min: 0 },
    description: { type: String, default: '' },
    instructions: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    productType: { type: String, enum: ['digital', 'physical'], default: 'digital' },
    physicalStock: { type: Number, default: 0, min: 0 },
    active: { type: Boolean, default: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // Default 'approved' matches existing behavior for every product
    // already in the database (your own catalog, which is never subject
    // to review) - the seller product-creation route explicitly
    // overrides this to 'pending' only for seller-submitted listings.
    approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved', index: true },
    rejectionReason: { type: String },
  },
  { timestamps: true }
);

export default (mongoose.models.CatalogProduct as Model<ICatalogProduct>) ||
  mongoose.model<ICatalogProduct>('CatalogProduct', CatalogProductSchema);
