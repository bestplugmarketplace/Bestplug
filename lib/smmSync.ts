import dbConnect from './mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { boostproviderRequest } from './boostprovider';
import { reversePanelPrepaidCharge } from './panelSettlement';
import { postReceipt, naira } from './receipts';
import { sendPushToUser } from './webPush';

// Keeps SMM orders in step with the provider. When an order is cancelled or
// refunded on the provider's side (including by the admin there), the
// customer's wallet is refunded here automatically:
//   Canceled / Refunded -> full refund, order marked refunded
//   Partial             -> refund for the part not delivered
//   Completed           -> marked final, never checked again
// Each order is claimed atomically, so it can only ever be refunded once.

const FINAL_OK = /^completed$/i;
const FULL_REFUND = /^(cancel+ed|refunded|fail(ed)?)$/i;
const PARTIAL = /^partial$/i;
// Orders placed before 23 Nov 2026 (Lagos) are never touched: cancelled
// ones before then may already have been refunded by hand. After that,
// orders are checked for up to 45 days.
const START = new Date('2026-11-23T00:00:00+01:00').getTime();
const LOOKBACK_DAYS = 45;
const sinceMs = () => Math.max(START, Date.now() - LOOKBACK_DAYS * 86400_000);
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface ProviderStatus {
  status?: string;
  remains?: string | number;
  charge?: string | number;
  error?: string;
}

/** Apply one provider status to one SMM order. Returns what happened. */
export async function applySmmStatus(txn: any, st: ProviderStatus): Promise<'refunded' | 'partial' | 'completed' | 'unchanged'> {
  const status = String(st?.status || '').trim();
  if (!status || txn.metadata?.providerFinal) return 'unchanged';
  if (!txn.createdAt || new Date(txn.createdAt).getTime() < sinceMs()) return 'unchanged';

  if (FINAL_OK.test(status)) {
    await Transaction.updateOne(
      { _id: txn._id, 'metadata.providerFinal': { $ne: true } },
      { $set: { 'metadata.providerFinal': true, 'metadata.providerStatus': status } },
    );
    return 'completed';
  }

  const full = FULL_REFUND.test(status);
  const partial = PARTIAL.test(status);
  if (!full && !partial) {
    if (txn.metadata?.providerStatus !== status) {
      await Transaction.updateOne({ _id: txn._id }, { $set: { 'metadata.providerStatus': status } });
    }
    return 'unchanged';
  }

  const qty = Number(txn.metadata?.quantity) || Number((String(txn.description).match(/x(\d+)/) || [])[1]) || 0;
  const remains = Math.max(0, Number(st.remains) || 0);
  let refund = full ? txn.amount : qty > 0 ? round2((txn.amount * Math.min(remains, qty)) / qty) : 0;
  refund = Math.min(round2(refund), txn.amount);

  // Claim: only one caller can ever move this order to final.
  const claimed = await Transaction.findOneAndUpdate(
    { _id: txn._id, status: 'success', 'metadata.providerFinal': { $ne: true } },
    {
      $set: {
        'metadata.providerFinal': true,
        'metadata.providerStatus': status,
        'metadata.refundedAmount': refund,
        ...(full ? { status: 'refunded' } : {}),
      },
    },
    { returnDocument: 'after' },
  );
  if (!claimed || refund <= 0) return partial ? 'partial' : 'unchanged';

  await User.updateOne({ _id: txn.userId }, { $inc: { walletBalance: refund } });
  try {
    await Transaction.create({
      userId: txn.userId,
      type: 'refund',
      description: `${full ? 'Refund' : 'Partial refund'}: ${txn.description}`,
      amount: refund,
      status: 'success',
      reference: `smm-refund-${txn._id}`,
      metadata: { smmTransactionId: String(txn._id), providerStatus: status, remains },
    });
  } catch (e: any) {
    console.error('SMM refund record failed (wallet already refunded):', e?.message);
  }
  if (full) await reversePanelPrepaidCharge(`smm-${txn.activationId}`);

  const uid = String(txn.userId);
  const service = txn.metadata?.serviceName || String(txn.description).replace(/^SMM order:\s*/, '');
  await Promise.allSettled([
    postReceipt(
      uid,
      'Refund',
      full ? 'Your boosting order was cancelled by the provider and fully refunded.' : 'Your boosting order was only partly delivered. The undelivered part has been refunded.',
      [
        ['Service', service],
        ['Order', txn.activationId],
        ...(partial ? ([['Not delivered', `${remains.toLocaleString()} of ${qty.toLocaleString()}`]] as [string, string][]) : []),
        ['Refunded', naira(refund)],
      ],
      'The money is back in your wallet.',
    ),
    sendPushToUser(uid, {
      title: full ? '↩️ Order refunded' : '↩️ Partial refund',
      body: `${naira(refund)} is back in your wallet (${service}).`,
      url: '/orders',
      tag: `smm-refund-${txn._id}`,
    }),
  ]);
  return full ? 'refunded' : 'partial';
}

/** Check open SMM orders with the provider in batches of 100. */
export async function syncSmmOrders(limit = 500) {
  await dbConnect();
  const since = new Date(sinceMs());
  const txns = await Transaction.find({
    type: 'smm',
    status: 'success',
    activationId: { $exists: true, $nin: [null, ''] },
    'metadata.providerFinal': { $ne: true },
    createdAt: { $gte: since },
  })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean<any[]>();

  const tally = { checked: 0, refunded: 0, partial: 0, completed: 0 };
  for (let i = 0; i < txns.length; i += 100) {
    const batch = txns.slice(i, i + 100);
    let res: Record<string, ProviderStatus> = {};
    try {
      res = await boostproviderRequest('status', { orders: batch.map((t) => t.activationId).join(',') });
    } catch (e) {
      console.error('SMM status batch failed:', e instanceof Error ? e.message : e);
      continue;
    }
    for (const t of batch) {
      const st = res?.[String(t.activationId)];
      if (!st || st.error) continue;
      tally.checked++;
      try {
        const r = await applySmmStatus(t, st);
        if (r !== 'unchanged') tally[r]++;
      } catch (e) {
        console.error('SMM sync apply failed:', t._id, e instanceof Error ? e.message : e);
      }
    }
  }
  return { pending: txns.length, ...tally };
}
