import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IHstoraPriceOverride extends Document {
  // HStora's own numeric product id (listing.id from lib/hstora.ts),
  // stored as a string - stable across fetches since it's their own
  // identifier, not something BestPlugMarketplace assigns.
  hstoraProductId: string;
  // The last known product name, purely for display in the admin tool -
  // never used for matching, only hstoraProductId is.
  productName: string;
  // Base price override in NGN, BEFORE your admin markup and any panel
  // markup - same "override the base, let markup still apply on top"
  // shape as CatalogItem.customPrice, for consistency.
  customBasePrice: number;
  createdAt: Date;
  updatedAt: Date;
}

const HstoraPriceOverrideSchema: Schema<IHstoraPriceOverride> = new Schema(
  {
    hstoraProductId: { type: String, required: true, unique: true, index: true },
    productName: { type: String, required: true },
    customBasePrice: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export default (mongoose.models.HstoraPriceOverride as Model<IHstoraPriceOverride>) ||
  mongoose.model<IHstoraPriceOverride>('HstoraPriceOverride', HstoraPriceOverrideSchema);
