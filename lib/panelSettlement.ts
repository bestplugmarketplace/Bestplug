import dbConnect from './mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { sendPushToUser } from './webPush';
import { sendTelegramMessage } from './telegram';
import { runAfterResponse } from './background';

// How a child-panel sale is settled between the reseller and us.
//
// Normal panel: the customer paid us, so the reseller's markup is credited
// to their panel wallet (panel_earning).
// Own-gateway panel: the customer paid the reseller through the reseller's
// Paystack, so our price is taken from the reseller's prepaid balance
// (panel_prepaid_charge) and no earning is credited.

async function gatewayOn(panelOwnerId: string) {
  await dbConnect();
  const o = await User.findById(panelOwnerId)
    .select('panelOwner.gateway.enabled panelOwner.prepaidBalance panelOwner.prepaidAlertThreshold')
    .lean<any>();
  return {
    on: !!o?.panelOwner?.gateway?.enabled,
    prepaid: Number(o?.panelOwner?.prepaidBalance || 0),
    threshold: Number(o?.panelOwner?.prepaidAlertThreshold || 0),
  };
}

/**
 * Before charging a customer: an own-gateway store needs enough prepaid
 * balance to cover the order (checked against the customer's price, which
 * is never below ours).
 */
export async function panelCanSell(panelOwnerId: string | null, customerPrice?: number) {
  if (!panelOwnerId) return { ok: true as const };
  try {
    const g = await gatewayOn(panelOwnerId);
    if (!g.on) return { ok: true as const };
    const need = Number.isFinite(customerPrice) && (customerPrice as number) > 0 ? (customerPrice as number) : 0.01;
    if (g.prepaid >= need) return { ok: true as const };
    runAfterResponse(() => notifyOwner(panelOwnerId, 'blocked', g.prepaid));
    return {
      ok: false as const,
      error: 'This store is temporarily unable to take orders. Please try again later or contact the store owner.',
    };
  } catch (e) {
    console.error('panelCanSell check failed:', e instanceof Error ? e.message : e);
    return { ok: true as const };
  }
}

/** After a successful sale. Never throws: the customer's order already went through. */
export async function settlePanelSale(p: {
  panelOwnerId: string | null;
  customerPrice: number;
  ourPrice: number;
  description: string;
  reference?: string;
}) {
  if (!p.panelOwnerId) return;
  const customerPrice = Math.round(Number(p.customerPrice) * 100) / 100;
  const ourPrice = Math.round(Number(p.ourPrice) * 100) / 100;
  try {
    const g = await gatewayOn(p.panelOwnerId);
    if (g.on) {
      if (!(ourPrice > 0)) return;
      // Unconditional: the order is already delivered, so the reseller owes
      // it even if a race takes the balance slightly negative. panelCanSell
      // then blocks new orders until they top up.
      const updated = await User.findByIdAndUpdate(
        p.panelOwnerId,
        { $inc: { 'panelOwner.prepaidBalance': -ourPrice } },
        { returnDocument: 'after' },
      )
        .select('panelOwner.prepaidBalance')
        .lean<any>();
      await Transaction.create({
        userId: p.panelOwnerId,
        type: 'panel_prepaid_charge',
        description: `Our price: ${p.description}`,
        amount: ourPrice,
        status: 'success',
        ...(p.reference ? { reference: `panel-prepaid-${p.reference}` } : {}),
        metadata: { customerPrice },
      });
      const after = Number(updated?.panelOwner?.prepaidBalance || 0);
      if (g.threshold > 0 && after < g.threshold && after + ourPrice >= g.threshold) {
        runAfterResponse(() => notifyOwner(p.panelOwnerId!, 'low', after));
      }
      return;
    }

    const earning = Math.round((customerPrice - ourPrice) * 100) / 100;
    if (earning <= 0) return;
    await User.findByIdAndUpdate(p.panelOwnerId, { $inc: { 'panelOwner.walletBalance': earning } });
    await Transaction.create({
      userId: p.panelOwnerId,
      type: 'panel_earning',
      description: `Panel sale: ${p.description} (markup on ₦${ourPrice.toLocaleString()})`,
      amount: earning,
      status: 'success',
      ...(p.reference ? { reference: `panel-earning-${p.reference}` } : {}),
    });
  } catch (e) {
    console.error('Panel settlement failed (sale itself succeeded):', e instanceof Error ? e.message : e, p);
  }
}

const lastBlockedAlert = new Map<string, number>();

async function notifyOwner(ownerId: string, kind: 'low' | 'blocked', balance: number) {
  if (kind === 'blocked') {
    const last = lastBlockedAlert.get(ownerId) || 0;
    if (Date.now() - last < 30 * 60 * 1000) return;
    lastBlockedAlert.set(ownerId, Date.now());
  }
  const text =
    kind === 'blocked'
      ? `Your store can't take orders: prepaid balance is ₦${balance.toLocaleString()}. Top up now.`
      : `Prepaid balance is low: ₦${balance.toLocaleString()}. Top up so orders don't stop.`;
  try {
    await sendPushToUser(ownerId, { title: kind === 'blocked' ? '⛔ Store paused' : '⚠️ Low prepaid balance', body: text, url: '/panel' });
  } catch { /* ignore */ }
  if (kind === 'blocked') {
    try {
      const o = await User.findById(ownerId).select('panelOwner.displayName email').lean<any>();
      await sendTelegramMessage(`⛔ Reseller "${o?.panelOwner?.displayName}" (${o?.email}) is out of prepaid balance (₦${balance.toLocaleString()}) - their customers can't order.`);
    } catch { /* ignore */ }
  }
}

/**
 * When a customer's order is refunded (e.g. a virtual number cancelled with
 * no code), give the reseller back the prepaid charge for it. Only applies
 * to own-gateway panels; safe to call for any order.
 */
export async function reversePanelPrepaidCharge(reference: string) {
  try {
    await dbConnect();
    const charge = await Transaction.findOne({ reference: `panel-prepaid-${reference}`, type: 'panel_prepaid_charge' })
      .select('userId amount')
      .lean<any>();
    if (!charge) return;
    try {
      await Transaction.create({
        userId: charge.userId,
        type: 'panel_prepaid_refund',
        description: 'Order refunded to customer - our price returned',
        amount: charge.amount,
        status: 'success',
        reference: `panel-prepaid-refund-${reference}`,
      });
    } catch (e: any) {
      if (e?.code === 11000) return; // already reversed
      throw e;
    }
    await User.updateOne({ _id: charge.userId }, { $inc: { 'panelOwner.prepaidBalance': charge.amount } });
  } catch (e) {
    console.error('Reverse panel prepaid charge failed:', e instanceof Error ? e.message : e, reference);
  }
}
