// Restore a backup file into a SEPARATE database so you can inspect it first.
//
//   node --env-file=.env.local scripts/restore-db.mjs backups/backup-XXXX.jsonl.gz
//
// Restores into the database named by RESTORE_DB (default "restore_test"),
// never into your live one, and refuses to write into a database that already
// has data. To go live from a restore, copy the collections you need across in
// the Atlas UI (or ask for help) after checking the data looks right.
import mongoose from 'mongoose';
import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';

const uri = process.env.MONGODB_URI;
const file = process.argv[2];
if (!uri || !file) { console.error('Usage: node --env-file=.env.local scripts/restore-db.mjs <backup file>'); process.exit(1); }

const { EJSON } = mongoose.mongo.BSON;
const target = process.env.RESTORE_DB || 'restore_test';
await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
const db = mongoose.connection.client.db(target);

const existing = await db.listCollections({}, { nameOnly: true }).toArray();
if (existing.length) { console.error(`Database "${target}" is not empty. Pick another with RESTORE_DB=...`); process.exit(1); }

const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
const batches = new Map();
const counts = {};
const flush = async (name) => {
  const b = batches.get(name);
  if (b?.length) { await db.collection(name).insertMany(b, { ordered: false }); batches.set(name, []); }
};
for await (const line of rl) {
  if (!line.trim()) continue;
  const { c, d } = EJSON.parse(line);
  if (!batches.has(c)) batches.set(c, []);
  batches.get(c).push(d);
  counts[c] = (counts[c] || 0) + 1;
  if (batches.get(c).length >= 500) await flush(c);
}
for (const name of batches.keys()) await flush(name);
await mongoose.disconnect();
console.log(`Restored into database "${target}":`);
for (const [n, c] of Object.entries(counts)) console.log(`  ${n}: ${c}`);
