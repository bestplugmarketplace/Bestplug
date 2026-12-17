// One-off: creates the Transaction indexes the app's queries need.
// Usage (Codespace): MONGODB_URI="<your uri>" node scripts/create-indexes.mjs
// Safe to re-run: createIndex is a no-op when the index already exists.
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) { console.error('Set MONGODB_URI first'); process.exit(1); }

await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
const col = mongoose.connection.collection('transactions');

const indexes = [
  // history / orders / balance lookups: find({ userId }) sorted by newest
  [{ userId: 1, createdAt: -1 }, { name: 'userId_1_createdAt_-1' }],
  // per-user filters by type/status (counts, wallet history, number history)
  [{ userId: 1, type: 1, status: 1 }, { name: 'userId_1_type_1_status_1' }],
  // public recent-activity feed + leaderboard style aggregations
  [{ status: 1, type: 1, createdAt: -1 }, { name: 'status_1_type_1_createdAt_-1' }],
  // webhook lookup by provider order id (only docs that have it)
  [{ 'metadata.externalOrderId': 1 }, { name: 'metadata.externalOrderId_1', partialFilterExpression: { 'metadata.externalOrderId': { $exists: true } } }],
];

for (const [key, opts] of indexes) {
  console.log('creating', opts.name, '...');
  await col.createIndex(key, { background: true, ...opts });
}
console.log('done:', (await col.indexes()).map((i) => i.name).join(', '));
await mongoose.disconnect();
