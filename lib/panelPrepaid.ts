import mongoose from 'mongoose';
import dbConnect from './mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';

// Reseller prepaid balance ("own payment gateway" panels).
// Every change is a single atomic update guarded on the balance, so two
// orders at the same moment can never take it below zero.

export const MIN_TOPUP = 1000;
export type TopUpSource = 'wallet' | 'earnings';

const round2 = (n: number) => Math.round(n * 100) / 100;

async function record(userId: any, type: string, amount: number, description: string, metadata: Record<string, unknown> = {}) {
  try {
    await Transaction.create({ userId, type, amount, description, status: 'success', metadata });
  } catch (e: any) {
    console.error(`Failed to record ${type}:`, e?.message);
  }
}

/**
 * Move money into the prepaid balance, from the reseller's normal wallet
 * (funded through our payment page) or from their panel earnings.
 */
export async function topUpPrepaid(userId: string, rawAmount: number, source: TopUpSource) {
  const amount = round2(Number(rawAmount));
  if (!Number.isFinite(amount) || amount < MIN_TOPUP) {
    return { ok: false as const, error: `Minimum top-up is ₦${MIN_TOPUP.toLocaleString()}` };
  }
  await dbConnect();
  const from = source === 'earnings' ? 'panelOwner.walletBalance' : 'walletBalance';
  const updated = await User.findOneAndUpdate(
    { _id: userId, 'panelOwner.status': 'approved', [from]: { $gte: amount } },
    { $inc: { [from]: -amount, 'panelOwner.prepaidBalance': amount } },
    { returnDocument: 'after' },
  ).select('walletBalance panelOwner.walletBalance panelOwner.prepaidBalance');
  if (!updated) {
    return {
      ok: false as const,
      error: source === 'earnings' ? 'Not enough panel earnings for that amount.' : 'Not enough wallet balance - fund your wallet first.',
    };
  }
  await record(userId, 'panel_prepaid_topup', amount, `Prepaid balance top-up from ${source === 'earnings' ? 'panel earnings' : 'wallet'}`, { source });
  return {
    ok: true as const,
    prepaidBalance: updated.panelOwner?.prepaidBalance ?? 0,
    walletBalance: updated.walletBalance,
    earnings: updated.panelOwner?.walletBalance ?? 0,
  };
}

/**
 * Take our base price for one customer order from the reseller's prepaid
 * balance. Returns ok:false if there isn't enough (the order must not go
 * ahead). Used from step 3 onwards.
 */
export async function chargePrepaid(ownerId: string | mongoose.Types.ObjectId, rawAmount: number, description: string, metadata: Record<string, unknown> = {}) {
  const amount = round2(Number(rawAmount));
  if (!Number.isFinite(amount) || amount <= 0) return { ok: true as const, prepaidBalance: null, crossedThreshold: false };
  await dbConnect();
  const updated = await User.findOneAndUpdate(
    { _id: ownerId, 'panelOwner.prepaidBalance': { $gte: amount } },
    { $inc: { 'panelOwner.prepaidBalance': -amount } },
    { returnDocument: 'after' },
  ).select('panelOwner.prepaidBalance panelOwner.prepaidAlertThreshold');
  if (!updated) return { ok: false as const, error: 'This store is temporarily unable to process orders. Please try again later.' };
  await record(ownerId, 'panel_prepaid_charge', amount, description, metadata);
  const after = updated.panelOwner?.prepaidBalance ?? 0;
  const threshold = updated.panelOwner?.prepaidAlertThreshold ?? 0;
  return { ok: true as const, prepaidBalance: after, crossedThreshold: threshold > 0 && after < threshold && after + amount >= threshold };
}

/** Give a charge back when the customer's order fails. */
export async function refundPrepaid(ownerId: string | mongoose.Types.ObjectId, rawAmount: number, description: string, metadata: Record<string, unknown> = {}) {
  const amount = round2(Number(rawAmount));
  if (!Number.isFinite(amount) || amount <= 0) return;
  await dbConnect();
  await User.updateOne({ _id: ownerId }, { $inc: { 'panelOwner.prepaidBalance': amount } });
  await record(ownerId, 'panel_prepaid_refund', amount, description, metadata);
}

export async function prepaidSummary(userId: string) {
  await dbConnect();
  const [user, history] = await Promise.all([
    User.findById(userId).select('walletBalance panelOwner.status panelOwner.walletBalance panelOwner.prepaidBalance panelOwner.prepaidAlertThreshold panelOwner.gateway.enabled').lean<any>(),
    Transaction.find({ userId, type: { $in: ['panel_prepaid_topup', 'panel_prepaid_charge', 'panel_prepaid_refund'] } })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('type amount description createdAt')
      .lean(),
  ]);
  if (!user?.panelOwner) return null;
  return {
    prepaidBalance: user.panelOwner.prepaidBalance ?? 0,
    alertThreshold: user.panelOwner.prepaidAlertThreshold ?? 5000,
    gatewayEnabled: !!user.panelOwner.gateway?.enabled,
    walletBalance: user.walletBalance ?? 0,
    earnings: user.panelOwner.walletBalance ?? 0,
    history,
  };
}
