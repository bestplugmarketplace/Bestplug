import mongoose, { Schema, Model } from 'mongoose';

// Gzipped JSON snapshots shared by every server instance (lib/hstora.ts),
// so a fresh/cold instance never has to rebuild them from the provider.
export interface ICacheBlob {
  key: string;
  at: Date;
  gz: Buffer;
}

const CacheBlobSchema = new Schema<ICacheBlob>({
  key: { type: String, required: true, unique: true },
  at: { type: Date, required: true },
  gz: { type: Buffer, required: true },
});

export default (mongoose.models.CacheBlob as Model<ICacheBlob>) || mongoose.model<ICacheBlob>('CacheBlob', CacheBlobSchema);
