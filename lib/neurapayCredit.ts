import { depositBonusFor } from './depositBonus';
import { runAfterResponse } from '@/lib/background';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { sendWalletFundedEmail } from '@/lib/email';
import { sendPushToUser } from '@/lib/webPush';
import { flagUser } from '@/lib/riskFlags';

const WELCOME_BONUS_PERCENT = 10;
const WELCOME_BONUS_MIN_DEPOSIT = 5000;
const WELCOME_BONUS_MAX_AMOUNT = 10000;

/**
 * Credits a user's wallet for a successful NeuraPay virtual-account
 * transfer. Called from BOTH the webhook handler and the manual
 * "check status" endpoint, since either one might see the successful
 * payment first (webhook delivery isn't instant/guaranteed).
 *
 * NeuraPay virtual accounts are PERSISTENT per user (see
 * app/api/wallet/fund-neurapay/route.ts) - the same account number can
 * receive many transfers over time, at whatever amount the customer
 * chooses. So unlike the old one-account-per-payment model, this does
 * NOT look up a pre-created pending Transaction. Instead it:
 *   1. Finds the USER by matching the virtual account number.
 *   2. Creates a brand new Transaction for THIS specific transfer.
 *   3. Uses NeuraPay's own transaction reference as our Transaction's
 *      unique `reference` field, so if the webhook fires twice (or the
 *      webhook AND a manual check both see it) for the same transfer,
 *      the second insert hits the unique index and is safely ignored -
 *      that's what prevents double-crediting the same transfer.
 */
export async function creditNeurapayTransaction(params: {
  reference?: string; // NeuraPay's own transaction reference (unique per transfer)
  virtualAccount?: string;
  grossAmount: number;
  netAmount: number;
  providerReference?: string;
}): Promise<{ credited: boolean; alreadyProcessed: boolean; newBalance: number }> {
  const { reference, virtualAccount, grossAmount, netAmount, providerReference } = params;

  if (!virtualAccount) {
    throw new Error('Missing virtual account number - cannot identify which user to credit');
  }
  if (!reference) {
    throw new Error('Missing NeuraPay transaction reference - required for idempotent crediting');
  }

  const user = await User.findOne({
    $or: [
      { 'neurapayAccounts.paga.accountNumber': virtualAccount },
      { 'neurapayAccounts.palmpay.accountNumber': virtualAccount },
    ],
  });

  if (!user) {
    throw new Error(`No user found with NeuraPay virtual account ${virtualAccount}`);
  }

  // Credit the customer the FULL amount they actually sent (gross) -
  // NeuraPay's own collection fee is absorbed by the store, not passed
  // on to the customer as a smaller-than-expected wallet credit. The fee
  // itself is still recorded in metadata below so it's visible for your
  // own accounting (how much NeuraPay's fees are costing you over time),
  // it's just no longer deducted from what the customer receives.
  const feeAmount = grossAmount > 0 && netAmount > 0 ? Math.max(0, grossAmount - netAmount) : 0;
  const creditAmount = grossAmount > 0 ? grossAmount : netAmount;

  // Idempotency: try to create the success record FIRST, keyed on
  // NeuraPay's own reference. If one already exists for this transfer
  // (duplicate webhook delivery, or webhook + manual check racing each
  // other), this throws E11000 and we treat it as already processed
  // instead of crediting twice.
  let txn;
  try {
    txn = await Transaction.create({
      userId: user._id,
      type: 'wallet_fund',
      description: `Wallet funding via NeuraPay (₦${creditAmount})`,
      amount: creditAmount,
      status: 'success',
      reference: `neurapay-${reference}`,
      metadata: { accountNumber: virtualAccount, providerReference, grossAmount, netAmount, feeAbsorbedByStore: feeAmount },
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      const existingUser = await User.findById(user._id);
      return { credited: false, alreadyProcessed: true, newBalance: existingUser?.walletBalance ?? 0 };
    }
    throw err;
  }

  const updatedUser = await User.findByIdAndUpdate(
    user._id,
    { $inc: { walletBalance: creditAmount } },
    { returnDocument: 'after' }
  );

  let finalBalance = updatedUser?.walletBalance ?? 0;

  const successfulDepositCount = await Transaction.countDocuments({
    userId: user._id,
    type: 'wallet_fund',
    status: 'success',
  });

  // Fraud/risk signals - both fire-and-forget so they never slow down or
  // block the actual wallet credit above.
  const LARGE_FIRST_DEPOSIT_THRESHOLD = 200000;
  if (successfulDepositCount === 1 && creditAmount >= LARGE_FIRST_DEPOSIT_THRESHOLD) {
    flagUser({
      userId: user._id,
      type: 'large_first_deposit',
      severity: 'medium',
      reason: `First-ever deposit was ₦${creditAmount.toLocaleString()}, above the ₦${LARGE_FIRST_DEPOSIT_THRESHOLD.toLocaleString()} review threshold`,
      metadata: { amount: creditAmount },
    });
  }

  const RAPID_DEPOSIT_WINDOW_MS = 10 * 60 * 1000;
  const RAPID_DEPOSIT_THRESHOLD = 3;
  Transaction.countDocuments({
    userId: user._id,
    type: 'wallet_fund',
    status: 'success',
    createdAt: { $gte: new Date(Date.now() - RAPID_DEPOSIT_WINDOW_MS) },
  })
    .then((recentDepositCount) => {
      if (recentDepositCount >= RAPID_DEPOSIT_THRESHOLD) {
        flagUser({
          userId: user._id,
          type: 'rapid_repeated_deposits',
          severity: 'high',
          reason: `${recentDepositCount} successful deposits within 10 minutes`,
          metadata: { count: recentDepositCount },
        });
      }
    })
    .catch((err) => console.error('Rapid deposit check failed:', err.message));

  if (successfulDepositCount === 1 && creditAmount >= WELCOME_BONUS_MIN_DEPOSIT) {
    const welcomeBonusAmount = Math.min(
      Math.round(creditAmount * (WELCOME_BONUS_PERCENT / 100)),
      WELCOME_BONUS_MAX_AMOUNT
    );
    try {
      await Transaction.create({
        userId: user._id,
        type: 'welcome_bonus',
        description: `Welcome bonus - ${WELCOME_BONUS_PERCENT}% of first deposit`,
        amount: welcomeBonusAmount,
        status: 'success',
        reference: `welcome-bonus-${user._id}`,
      });

      const bonusedUser = await User.findByIdAndUpdate(
        user._id,
        { $inc: { walletBalance: welcomeBonusAmount } },
        { returnDocument: 'after' }
      );

      finalBalance = bonusedUser?.walletBalance ?? finalBalance;
    } catch (bonusError: any) {
      if (bonusError?.code !== 11000) {
        console.error('Welcome bonus error:', bonusError.message);
      }
    }
  }

  // Deposit bonus (2% from ₦10k up to 10% from ₦100k). Not on a first
  // deposit that already got the welcome bonus, so the two never stack.
  // Unique reference per deposit: a repeated webhook can't pay it twice.
  let depositBonus = 0;
  const gotWelcome = successfulDepositCount === 1 && creditAmount >= WELCOME_BONUS_MIN_DEPOSIT;
  const { percent: bonusPercent, bonus } = depositBonusFor(creditAmount);
  if (!gotWelcome && bonus > 0) {
    try {
      await Transaction.create({
        userId: user._id,
        type: 'deposit_bonus',
        description: `Deposit bonus - ${bonusPercent}% extra on ₦${creditAmount.toLocaleString()}`,
        amount: bonus,
        status: 'success',
        reference: `deposit-bonus-${reference}`,
      });
      const bonused = await User.findByIdAndUpdate(user._id, { $inc: { walletBalance: bonus } }, { returnDocument: 'after' });
      finalBalance = bonused?.walletBalance ?? finalBalance;
      depositBonus = bonus;
    } catch (e: any) {
      if (e?.code !== 11000) console.error('Deposit bonus error:', e?.message);
    }
  }

  // The old one-time referral bonus (paid on the referred user's first
  // deposit) has been fully replaced by an ongoing 10% commission on the
  // referred user's actual purchases instead - see
  // lib/referralCommission.ts, called from each buy route. Nothing to do
  // here anymore on a deposit specifically.

  runAfterResponse(
    () => sendWalletFundedEmail({
      to: user.email,
      amount: creditAmount,
      newBalance: finalBalance,
    }),
    () => sendPushToUser(String(user._id), {
      title: 'Wallet funded',
      body: `₦${creditAmount.toLocaleString()} added${depositBonus ? ` + ₦${depositBonus.toLocaleString()} bonus 🎁` : ''}. New balance: ₦${finalBalance.toLocaleString()}.`,
      url: '/dashboard',
      tag: `fund-${reference}`,
    })
  );

  return { credited: true, alreadyProcessed: false, newBalance: finalBalance };
}
