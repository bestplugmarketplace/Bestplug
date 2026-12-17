import dbConnect from './mongodb';
import Transaction from '@/models/Transaction';
import User from '@/models/User';
import Dispute from '@/models/Dispute';

// Releases any seller_earning Transactions past their 24-hour hold with
// no OPEN dispute against them - credited to the seller's wallet and
// flipped from 'pending' to 'success'.
//
// Why "check on access" instead of a real cron job: Vercel Cron requires
// extra project configuration and, on some plan tiers, has minimum
// interval restrictions - a genuine scheduled job is more infrastructure
// than this needs. Since a seller only cares about their balance being
// accurate when they're actually looking at it, checking (and releasing)
// on every dashboard load is effectively just as good from their
// perspective, with zero extra infrastructure. If a dispute IS open, the
// earning stays held - it only ever gets released or refunded by the
// admin's resolution action (see app/api/admin/disputes/[id]/route.ts),
// never by this sweep.
export async function releaseMaturedEarnings(sellerId?: string): Promise<number> {
  await dbConnect();

  const nowIso = new Date().toISOString();
  const query: Record<string, any> = {
    type: 'seller_earning',
    status: 'pending',
    'metadata.releaseAt': { $lte: nowIso },
  };
  if (sellerId) query.userId = sellerId;

  const matured = await Transaction.find(query);
  let releasedCount = 0;

  for (const txn of matured) {
    const buyerTransactionId = txn.metadata?.buyerTransactionId;
    const hasOpenDispute = buyerTransactionId
      ? await Dispute.exists({ transactionId: buyerTransactionId, status: 'open' })
      : false;

    if (hasOpenDispute) continue; // stays held until the dispute is resolved

    txn.status = 'success';
    await txn.save();
    await User.findByIdAndUpdate(txn.userId, { $inc: { 'seller.walletBalance': txn.amount } });
    releasedCount++;
  }

  return releasedCount;
}
