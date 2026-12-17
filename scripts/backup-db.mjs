// Full database backup -> one compressed file you can download and keep.
//
//   node --env-file=.env.local scripts/backup-db.mjs
//
// Writes backups/backup-<date>.jsonl.gz (one JSON line per document, in
// Extended JSON so ids and dates restore exactly). READ-ONLY: it never
// changes your database. The file contains customer data (emails, balances,
// password hashes): keep it private, never commit it (backups/ is gitignored).
import mongoose from 'mongoose';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const uri = process.env.MONGODB_URI;
if (!uri) { console.error('MONGODB_URI is not set (use --env-file=.env.local)'); process.exit(1); }

const { EJSON } = mongoose.mongo.BSON;
await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
const db = mongoose.connection.db;

fs.mkdirSync('backups', { recursive: true });
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const file = `backups/backup-${stamp}.jsonl.gz`;

const counts = {};
async function* lines() {
  const cols = await db.listCollections({}, { nameOnly: true }).toArray();
  for (const { name } of cols) {
    if (name.startsWith('system.')) continue;
    counts[name] = 0;
    for await (const doc of db.collection(name).find({})) {
      counts[name]++;
      yield EJSON.stringify({ c: name, d: doc }, { relaxed: false }) + '\n';
    }
  }
}

await pipeline(Readable.from(lines()), zlib.createGzip(), fs.createWriteStream(file));
await mongoose.disconnect();

const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`Backed up ${total} documents from ${Object.keys(counts).length} collections:`);
for (const [n, c] of Object.entries(counts)) console.log(`  ${n}: ${c}`);
console.log(`\nSaved: ${file} (${(fs.statSync(file).size / 1024 / 1024).toFixed(2)} MB)`);
console.log('Download it and keep a copy off this Codespace (e.g. Google Drive).');
