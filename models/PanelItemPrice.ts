import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IPanelItemPrice extends Document {
  panelOwnerId: mongoose.Types.ObjectId;
  // 'catalog' items are keyed by the CatalogItem's own _id (a specific
  // unit). 'hstora' items are keyed by HStora's own product id (a
  // string, same id used in models/HstoraPriceOverride.ts) - there's no
  // per-unit concept for HStora, just per-product.
  itemType: 'catalog' | 'hstora';
  itemId: string;
  productName: string;
  // This IS the final price the panel owner's customers pay - no admin
  // markup, no panel markup, nothing stacked on top. Confirmed
  // deliberately this way per the panel owner's own explicit request.
  finalPrice: number;
  createdAt: Date;
  updatedAt: Date;
}

const PanelItemPriceSchema: Schema<IPanelItemPrice> = new Schema(
  {
    panelOwnerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    itemType: { type: String, enum: ['catalog', 'hstora'], required: true },
    itemId: { type: String, required: true },
    productName: { type: String, required: true },
    finalPrice: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

// One price per panel owner per item - setting a new one for the same
// (panelOwnerId, itemType, itemId) replaces the old one via upsert,
// never creates a duplicate.
PanelItemPriceSchema.index({ panelOwnerId: 1, itemType: 1, itemId: 1 }, { unique: true });

export default (mongoose.models.PanelItemPrice as Model<IPanelItemPrice>) ||
  mongoose.model<IPanelItemPrice>('PanelItemPrice', PanelItemPriceSchema);
