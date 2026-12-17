import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import RateLimit from '@/models/RateLimit';

// Prices and free allowances for the X account checker. Change in Vercel env.
const num = (v: string | undefined, d: number) => {
  const n = parseFloat(v || '');
  return Number.isFinite(n) && n >= 0 ? n : d;
};
export const X_CHECK = {
  statusPrice: () => num(process.env.X_CHECK_STATUS_PRICE_NGN, 3),
  visibilityPrice: () => num(process.env.X_CHECK_VISIBILITY_PRICE_NGN, 30),
  freeStatusPerDay: () => Math.floor(num(process.env.X_CHECK_FREE_STATUS_PER_DAY, 10)),
  freeVisibilityPerDay: () => Math.floor(num(process.env.X_CHECK_FREE_VISIBILITY_PER_DAY, 1)),
  configured: () => !!process.env.TWITTERAPI_IO_KEY,
  // Paid (wallet-charged) checks stay off until X_CHECK_PAID_ENABLED=true.
  paidEnabled: () => process.env.X_CHECK_PAID_ENABLED === 'true',
  // Minimum gap between provider requests, shared by ALL visitors. The
  // provider's free tier allows one request every 5 seconds; set to 0 on a
  // paid provider plan.
  minIntervalMs: () => Math.floor(num(process.env.X_CHECK_MIN_INTERVAL_MS, 5600)),
};

export type CheckKind = 'status' | 'visibility';
const cap = (kind: CheckKind) => (kind === 'status' ? X_CHECK.freeStatusPerDay() : X_CHECK.freeVisibilityPerDay());
const dayKey = (kind: CheckKind, who: string) => `xcheck:${kind}:${who}:${new Date().toISOString().slice(0, 10)}`;

export async function freeLeft(kind: CheckKind, who: string): Promise<number> {
  await dbConnect();
  const doc = await RateLimit.findOne({ key: dayKey(kind, who) }).select('count').lean<any>();
  return Math.max(0, cap(kind) - (doc?.count || 0));
}

/** Reserve up to `want` free checks for today; returns how many were granted. */
export async function takeFree(kind: CheckKind, who: string, want: number): Promise<number> {
  const granted = Math.min(want, await freeLeft(kind, who));
  if (granted > 0) {
    await RateLimit.updateOne(
      { key: dayKey(kind, who) },
      { $inc: { count: granted }, $setOnInsert: { windowStart: new Date() } },
      { upsert: true }
    );
  }
  return granted;
}

/** Give back free checks that produced no definite answer. */
export async function returnFree(kind: CheckKind, who: string, n: number) {
  if (n > 0) await RateLimit.updateOne({ key: dayKey(kind, who) }, { $inc: { count: -n } });
}

/** Atomic wallet debit. False = not enough balance (nothing taken). */
export async function debit(userId: string, amount: number): Promise<boolean> {
  if (amount <= 0) return true;
  await dbConnect();
  const u = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: amount } },
    { $inc: { walletBalance: -amount } },
    { returnDocument: 'after' }
  );
  return !!u;
}

export async function refund(userId: string, amount: number) {
  if (amount > 0) await User.findByIdAndUpdate(userId, { $inc: { walletBalance: amount } });
}

/** One history row per checker run (a run is many small requests), totalled as it goes. */
export async function recordRun(userId: string, runId: string, kind: CheckKind, charged: number, checked: number) {
  if (charged <= 0) return;
  try {
    await Transaction.updateOne(
      { reference: `xcheck_${userId}_${runId}` },
      {
        $inc: { amount: charged, 'metadata.checked': checked },
        $setOnInsert: {
          userId,
          type: 'tool_check',
          description: kind === 'status' ? 'X account checker (status)' : 'X account checker (visibility)',
          status: 'success',
        },
      },
      // setDefaultsOnInsert off: the schema's default `metadata: {}` would clash with $inc on metadata.checked.
      { upsert: true, setDefaultsOnInsert: false }
    );
  } catch (e: any) {
    console.error('[x-check] failed to record run:', e?.message || e);
  }
}

export const RUN_ID_RE = /^[a-z0-9]{8,32}$/;

/**
 * Global request spacing across every serverless instance: each caller
 * atomically books the next free time slot in MongoDB, then waits for it.
 * Throws if the queue is too long, so the caller reports "busy" instead of
 * hanging.
 */
export async function waitForProviderSlot() {
  const interval = X_CHECK.minIntervalMs();
  if (interval <= 0) return;
  await dbConnect();
  const res: any = await RateLimit.collection.findOneAndUpdate(
    { key: 'xcheck:slot' },
    [{ $set: { count: 0, windowStart: { $add: [{ $max: [{ $ifNull: ['$windowStart', '$$NOW'] }, '$$NOW'] }, interval] } } }],
    { upsert: true, returnDocument: 'after' }
  );
  const doc = res?.value ?? res;
  const slot = new Date(doc?.windowStart).getTime() - interval;
  const wait = slot - Date.now();
  if (wait > 40000) throw new Error('checker busy');
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
