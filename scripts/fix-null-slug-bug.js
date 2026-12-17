// ONE-TIME cleanup script - run this once, then delete it (or just
// leave it, it's harmless to run again since it only touches documents
// that still have the bug).
//
// Fixes the live data side of the null-slug registration bug: any user
// document where panelOwner.slug or panelOwner.customDomain is
// explicitly `null` (not a real panel owner - just caught the bad
// default before the schema fix went in) gets those two fields REMOVED
// entirely, converting them from "explicitly null" (which the sparse
// unique index does NOT skip) to genuinely absent (which it does).
// Genuine panel owners with a real slug/domain string are completely
// unaffected - this only touches documents where the value is
// literally null.
//
// Usage: node scripts/fix-null-slug-bug.js
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

// Reads .env.local directly rather than depending on the `dotenv`
// package, which isn't an actual dependency of this project - avoids
// needing an extra npm install just for this one-time script.
function loadEnvLocal() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

async function main() {
  loadEnvLocal();

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not found - make sure .env.local is set up (or export it manually before running this).');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to database.');

  const db = mongoose.connection.db;
  const users = db.collection('users');

  const slugResult = await users.updateMany(
    { 'panelOwner.slug': null },
    { $unset: { 'panelOwner.slug': '' } }
  );
  console.log(`Fixed ${slugResult.modifiedCount} user(s) with a stuck null panelOwner.slug.`);

  const domainResult = await users.updateMany(
    { 'panelOwner.customDomain': null },
    { $unset: { 'panelOwner.customDomain': '' } }
  );
  console.log(`Fixed ${domainResult.modifiedCount} user(s) with a stuck null panelOwner.customDomain.`);

  console.log('Done. New registrations should work again now.');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Cleanup script failed:', err);
  process.exit(1);
});
