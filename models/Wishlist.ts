import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IWishlistItem {
  productId: string;
  type: 'account' | 'catalog' | 'smm';
  name: string;
  category?: string;
  price?: number;
  addedAt: Date;
}

export interface IWishlist extends Document {
  userId: mongoose.Types.ObjectId;
  items: IWishlistItem[];
}

const WishlistItemSchema = new Schema<IWishlistItem>(
  {
    productId: { type: String, required: true },
    type: { type: String, enum: ['account', 'catalog', 'smm'], required: true },
    name: { type: String, required: true },
    category: { type: String },
    // Snapshot of the price at the time it was saved - shown on the
    // wishlist page as a reference point, not re-fetched live, so a
    // saved item still shows something sensible even if the provider
    // listing later disappears or changes price.
    price: { type: Number },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const WishlistSchema = new Schema<IWishlist>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  items: { type: [WishlistItemSchema], default: [] },
});

const Wishlist = (mongoose.models.Wishlist as Model<IWishlist>) || mongoose.model<IWishlist>('Wishlist', WishlistSchema);
export default Wishlist;
