import mongoose, { Schema, Document, Model } from 'mongoose';

// One review per (product, buyer) pair - enforced by the unique index
// below, not just app-level logic - a buyer can update their existing
// review by re-submitting, but can never create a second one for the
// same product no matter how many times they buy it again.
export interface IReview extends Document {
  productId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const ReviewSchema: Schema<IReview> = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'CatalogProduct', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', maxlength: 1000 },
  },
  { timestamps: true }
);

ReviewSchema.index({ productId: 1, userId: 1 }, { unique: true });

export default (mongoose.models.Review as Model<IReview>) || mongoose.model<IReview>('Review', ReviewSchema);
