import mongoose, { Schema, Document, Model } from 'mongoose';

// One document (key "hstora") holding the admin's hide rules for HStora
// logs: specific product ids, whole categories, and name keywords.
export interface ILogVisibility extends Document {
  key: string;
  hiddenIds: string[];
  hiddenCategories: string[];
  hiddenKeywords: string[];
  updatedAt: Date;
}

const LogVisibilitySchema: Schema<ILogVisibility> = new Schema(
  {
    key: { type: String, required: true, unique: true },
    hiddenIds: { type: [String], default: [] },
    hiddenCategories: { type: [String], default: [] },
    hiddenKeywords: { type: [String], default: [] },
  },
  { timestamps: true },
);

const LogVisibility: Model<ILogVisibility> =
  mongoose.models.LogVisibility || mongoose.model<ILogVisibility>('LogVisibility', LogVisibilitySchema);

export default LogVisibility;
