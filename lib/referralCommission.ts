import User from '@/models/User';
import Transaction from '@/models/Transaction';

const COMMISSION_PERCENT = 10;
const COMMISSION_WINDOW_DAYS = 60;

// Ongoing referral commission - replaces the old one-time ₦500 signup
// bonus entirely. Every purchase a referred user makes, across every
// product type in the app, credits their referrer 10% of what they
// actually paid - but only within 60 days of the REFERRED user's own
// signup date, not 60 days from any particular purchase. Call this from
// every buy route right after a purchase succeeds, passing the price the
// customer actually paid and a unique id for that specific purchase
// (their own transaction's _id works well) so this can never double-credit
// the same purchase twice.
//
// Deliberately silent on any failure (never throws) - a referral
// commission issue should never be the thing that makes an otherwise
// successful purchase look like it failed to the customer.
export async function creditReferralCommission(params: {
  buyerId: string;
  purchaseAmount: number;
  buyerTransactionId: string;
  description: string;
}): Promise<void> {
  try {
    const buyer = await User.findById(params.buyerId).select('referredBy createdAt name');
    if (!buyer?.referredBy) return;

    const windowMs = COMMISSION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
    const signupAge = Date.now() - new Date(buyer.createdAt).getTime();
    if (signupAge > windowMs) return;

    const commission = Math.round(params.purchaseAmount * (COMMISSION_PERCENT / 100) * 100) / 100;
    if (commission <= 0) return;

    await Transaction.create({
      userId: buyer.referredBy,
      type: 'referral_commission',
      description: `10% referral commission - ${buyer.name || 'referred friend'}: ${params.description}`,
      amount: commission,
      status: 'success',
      reference: `referral-commission-${params.buyerTransactionId}`,
      metadata: { buyerId: String(buyer._id) },
    });

    await User.findByIdAndUpdate(buyer.referredBy, { $inc: { walletBalance: commission } });
  } catch (e: any) {
    // Duplicate reference (code 11000) means this exact purchase was
    // already processed - not a real error, just idempotency working.
    // Anything else gets logged but never thrown, per the reasoning above.
    if (e?.code !== 11000) {
      console.error('Referral commission error:', e?.message || e);
    }
  }
}
