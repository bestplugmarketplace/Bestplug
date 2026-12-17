import mongoose, { Schema, Document, Model } from 'mongoose';

// A customer's overall rating of the store (one per customer, editable).
// Separate from Review, which is tied to a marketplace product: most orders
// (numbers, SMM, accounts) have no marketplace product to review.
export interface IStoreReview extends Document {
  userId: mongoose.Types.ObjectId;
  rating: number;
  comment: string;
  hidden: boolean; // set true (in the database) to keep a review off the homepage
  createdAt: Date;
  updatedAt: Date;
}

const StoreReviewSchema: Schema<IStoreReview> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', maxlength: 500 },
    hidden: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default (mongoose.models.StoreReview as Model<IStoreReview>) ||
  mongoose.model<IStoreReview>('StoreReview', StoreReviewSchema);
