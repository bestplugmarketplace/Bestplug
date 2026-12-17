import { postReceipt, naira } from './receipts';
import { runAfterResponse } from './background';
import Transaction from '@/models/Transaction';
import { reversePanelPrepaidCharge } from './panelSettlement';
import User from '@/models/User';
import { cancelNumber, checkStatus } from '@/lib/benotp';

export type RefundOutcome =
  | { outcome: 'refunded'; refunded: number }
  | { outcome: 'code_received'; code: string | null }
  | { outcome: 'already_cancelled' }
  | { outcome: 'busy' }
  | { outcome: 'failed'; error: string };

/**
 * Cancel a BenOTP virtual-number order and refund the buyer - safely.
 *
 * - `auto: true` (timer / sweep): first asks the provider whether a code
 *   already arrived; if so nothing is cancelled and the code is returned.
 *   If the provider already cancelled/released the number, the buyer is
 *   refunded without calling cancel again (the provider has returned the
 *   money to us).
 * - An atomic lock stops a double-tap, the page timer and the sweep from
 *   ever refunding the same order twice.
 * - The wallet is only credited after the provider confirms the cancel.
 */
export async function cancelAndRefundNumber(txn: any, opts: { auto?: boolean } = {}): Promise<RefundOutcome> {
  if (txn.status === 'refunded' || txn.metadata?.cancelled) return { outcome: 'already_cancelled' };

  const pool = txn.metadata?.pool;
  if (!pool) return { outcome: 'failed', error: 'Missing pool information for this order' };
  const activationId = String(txn.activationId);

  let providerAlreadyCancelled = false;
  if (opts.auto) {
    try {
      const s = await checkStatus(pool, activationId);
      if (s.status === 'completed') {
        if (!txn.metadata?.smsNotified) {
          await Transaction.updateOne({ _id: txn._id }, { $set: { 'metadata.smsNotified': true } });
        }
        return { outcome: 'code_received', code: s.code };
      }
      if (s.status === 'cancelled') providerAlreadyCancelled = true;
    } catch (e: any) {
      // Can't verify -> don't risk cancelling a number that may have a code.
      return { outcome: 'failed', error: 'Could not check the number status' };
    }
  }

  const claimed = await Transaction.findOneAndUpdate(
    {
      _id: txn._id,
      status: { $ne: 'refunded' },
      'metadata.cancelled': { $ne: true },
      'metadata.cancelLock': { $ne: true },
    },
    { $set: { 'metadata.cancelLock': true } }
  );
  if (!claimed) return { outcome: 'busy' };

  try {
    if (!providerAlreadyCancelled) await cancelNumber(pool, activationId);
  } catch (e: any) {
    await Transaction.updateOne({ _id: txn._id }, { $unset: { 'metadata.cancelLock': '' } });
    console.error('Upstream provider error:', e.message || e);
    return { outcome: 'failed', error: 'Failed to cancel with provider' };
  }

  await User.findByIdAndUpdate(txn.userId, { $inc: { walletBalance: txn.amount } });
  await reversePanelPrepaidCharge(`benotp-${activationId}`);
  {
    const m = txn.metadata || {};
    const amount = txn.amount;
    const uid = String(txn.userId);
    const service = m.service || (String(txn.description).match(/\(([^()]+)\)\s*$/) || [])[1];
    runAfterResponse(() =>
      postReceipt(uid, 'Refund', opts.auto ? 'No code arrived in time, so your number was cancelled and refunded.' : 'Your number was cancelled and refunded.', [
        ['Service', service],
        ['Number', m.phoneNumber],
        ['Order', activationId],
        ['Refunded', naira(amount)],
      ], 'The money is back in your wallet. You can try another number anytime.'),
    );
  }
  await Transaction.updateOne(
    { _id: txn._id },
    { $set: { status: 'refunded', 'metadata.cancelled': true, ...(opts.auto ? { 'metadata.autoCancelled': true } : {}) }, $unset: { 'metadata.cancelLock': '' } }
  );
  return { outcome: 'refunded', refunded: txn.amount };
}

/** Auto-cancel threshold: one minute before the 20-minute window ends. */
export const AUTO_CANCEL_MINUTES = 19;

/** Refund this user's (or everyone's, if userId omitted) stale BenOTP orders that never got a code. */
export async function sweepStaleNumbers(userId?: string, limit = 5) {
  const cutoff = new Date(Date.now() - AUTO_CANCEL_MINUTES * 60 * 1000);
  const stale = await Transaction.find({
    ...(userId ? { userId } : {}),
    type: 'virtual_number',
    'metadata.provider': 'benotp',
    status: { $ne: 'refunded' },
    'metadata.cancelled': { $ne: true },
    'metadata.smsNotified': { $ne: true },
    createdAt: { $lte: cutoff, $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  })
    .sort({ createdAt: -1 })
    .limit(limit);

  const results = await Promise.allSettled(stale.map((t) => cancelAndRefundNumber(t, { auto: true })));
  return results.filter((r) => r.status === 'fulfilled' && (r.value as RefundOutcome).outcome === 'refunded').length;
}
