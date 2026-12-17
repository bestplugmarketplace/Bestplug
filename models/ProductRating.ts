import mongoose, { Schema, Model } from 'mongoose';

// Verified-buyer star rating for any product id (logs 'buyacc2_…' or an
// in-house product id). One per buyer per product; re-rating updates it.
export interface IProductRating {
  productId: string;
  userId: mongoose.Types.ObjectId;
  displayName: string;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProductRatingSchema = new Schema<IProductRating>(
  {
    productId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    displayName: { type: String, default: 'Customer', maxlength: 40 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true },
);
ProductRatingSchema.index({ productId: 1, userId: 1 }, { unique: true });

export default (mongoose.models.ProductRating as Model<IProductRating>) ||
  mongoose.model<IProductRating>('ProductRating', ProductRatingSchema);
