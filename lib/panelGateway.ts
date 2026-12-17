import mongoose from 'mongoose';
import dbConnect from './mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { open, seal } from './secretBox';

const PAYSTACK = 'https://api.paystack.co';
export const MIN_FUND = 100;
export const MAX_FUND = 5_000_000;

const PK_RE = /^pk_(live|test)_[A-Za-z0-9]{20,}$/;
const SK_RE = /^sk_(live|test)_[A-Za-z0-9]{20,}$/;

async function paystack(secret: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${PAYSTACK}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok && data?.status !== false, status: res.status, data };
}

/** Check a reseller's keys with Paystack and save them (secret encrypted). */
export async function saveGatewayKeys(ownerId: string, publicKey: string, secretKey: string) {
  const pk = String(publicKey || '').trim();
  const sk = String(secretKey || '').trim();
  if (!PK_RE.test(pk)) return { ok: false as const, error: 'Public key should start with pk_live_ or pk_test_' };
  if (!SK_RE.test(sk)) return { ok: false as const, error: 'Secret key should start with sk_live_ or sk_test_' };
  const mode = sk.startsWith('sk_live_') ? 'live' : 'test';
  if (!pk.startsWith(`pk_${mode}_`)) return { ok: false as const, error: 'Public and secret keys must both be live or both be test.' };

  // A real call with the secret key proves it works.
  const check = await paystack(sk, '/balance').catch(() => null);
  if (!check || check.status === 401) return { ok: false as const, error: 'Paystack rejected this secret key. Copy it again from Settings → API Keys.' };
  if (!check.ok) return { ok: false as const, error: 'Could not reach Paystack to check the key. Try again in a minute.' };

  await dbConnect();
  const r = await User.updateOne(
    { _id: ownerId, 'panelOwner.status': 'approved' },
    {
      $set: {
        'panelOwner.gateway.provider': 'paystack',
        'panelOwner.gateway.publicKey': pk,
        'panelOwner.gateway.secretKeyLast4': sk.slice(-4),
        'panelOwner.gateway.mode': mode,
        'panelOwner.gateway.verifiedAt': new Date(),
        panelGatewaySecret: seal(sk),
      },
    },
  );
  if (!r.matchedCount) return { ok: false as const, error: 'Your panel must be active first.' };
  return { ok: true as const, mode };
}

export async function removeGatewayKeys(ownerId: string) {
  await dbConnect();
  await User.updateOne(
    { _id: ownerId },
    { $unset: { 'panelOwner.gateway': '', panelGatewaySecret: '' } },
  );
}

/** What the reseller sees about their gateway (never the secret). */
export async function gatewayStatus(ownerId: string) {
  await dbConnect();
  const u = await User.findById(ownerId).select('panelOwner.gateway panelOwner.customDomain panelOwner.customDomainStatus').lean<any>();
  const g = u?.panelOwner?.gateway;
  return {
    ownerId: String(ownerId),
    connected: !!g?.publicKey,
    publicKey: g?.publicKey || null,
    secretKeyLast4: g?.secretKeyLast4 || null,
    mode: g?.mode || null,
    verifiedAt: g?.verifiedAt || null,
    enabled: !!g?.enabled,
    domain: u?.panelOwner?.customDomainStatus === 'connected' ? u.panelOwner.customDomain : null,
  };
}

/** The reseller gateway a customer should pay through, if their panel has one switched on. */
export async function gatewayForCustomer(customerId: string) {
  await dbConnect();
  const customer = await User.findById(customerId).select('panelOwnerId email name suspended').lean<any>();
  if (!customer?.panelOwnerId) return null;
  const owner = await User.findById(customer.panelOwnerId)
    .select('+panelGatewaySecret panelOwner.gateway.publicKey panelOwner.gateway.enabled panelOwner.status panelOwner.displayName')
    .lean<any>();
  const g = owner?.panelOwner?.gateway;
  if (!owner || owner.panelOwner?.status !== 'approved' || !g?.enabled || !g.publicKey || !owner.panelGatewaySecret) return null;
  return {
    customer,
    ownerId: String(owner._id),
    displayName: owner.panelOwner.displayName as string,
    publicKey: g.publicKey as string,
    secret: () => open(owner.panelGatewaySecret),
  };
}

async function ownerSecret(ownerId: string): Promise<string | null> {
  await dbConnect();
  const o = await User.findById(ownerId).select('+panelGatewaySecret').lean<any>();
  const sealed = o?.panelGatewaySecret;
  return sealed ? open(sealed) : null;
}

/** Start a Paystack payment for a panel customer. Returns the checkout URL. */
export async function startPayment(customerId: string, rawAmount: number, callbackUrl: string) {
  const amount = Math.round(Number(rawAmount));
  if (!Number.isFinite(amount) || amount < MIN_FUND || amount > MAX_FUND) {
    return { ok: false as const, error: `Enter an amount between ₦${MIN_FUND} and ₦${MAX_FUND.toLocaleString()}` };
  }
  const gw = await gatewayForCustomer(customerId);
  if (!gw) return { ok: false as const, error: 'Card payments are not available here.' };
  if (gw.customer.suspended) return { ok: false as const, error: 'Your account is suspended. Contact support.' };

  const reference = `SSP-${gw.ownerId.slice(-6)}-${customerId.slice(-6)}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const r = await paystack(gw.secret(), '/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: gw.customer.email,
      amount: amount * 100,
      currency: 'NGN',
      reference,
      callback_url: callbackUrl,
      metadata: { bestplug: true, customerId, ownerId: gw.ownerId },
    }),
  });
  if (!r.ok || !r.data?.data?.authorization_url) {
    return { ok: false as const, error: r.data?.message || 'Could not start the payment. Try again.' };
  }
  return { ok: true as const, url: r.data.data.authorization_url as string, reference };
}

/**
 * Check a payment with Paystack and credit the customer's wallet once.
 * Used by the return page and by the webhook; whichever runs first wins.
 */
export async function confirmPayment(ownerId: string, reference: string) {
  if (!/^SSP-[A-Za-z0-9-]{8,80}$/.test(String(reference || ''))) return { ok: false as const, error: 'Invalid reference' };
  if (!mongoose.isValidObjectId(ownerId)) return { ok: false as const, error: 'Invalid store' };
  const secret = await ownerSecret(ownerId);
  if (!secret) return { ok: false as const, error: 'Store payment settings not found' };

  const r = await paystack(secret, `/transaction/verify/${encodeURIComponent(reference)}`);
  const t = r.data?.data;
  if (!r.ok || !t) return { ok: false as const, error: 'Payment not found' };
  if (t.status !== 'success') return { ok: false as const, pending: true, error: `Payment ${t.status || 'not completed'}` };
  if (t.currency !== 'NGN') return { ok: false as const, error: 'Unsupported currency' };

  const meta = typeof t.metadata === 'string' ? JSON.parse(t.metadata || '{}') : t.metadata || {};
  const customerId = String(meta.customerId || '');
  if (String(meta.ownerId || '') !== String(ownerId) || !mongoose.isValidObjectId(customerId)) {
    return { ok: false as const, error: 'Payment does not belong to this store' };
  }
  const customer = await User.findById(customerId).select('panelOwnerId').lean<any>();
  if (!customer || String(customer.panelOwnerId) !== String(ownerId)) return { ok: false as const, error: 'Customer mismatch' };

  const amount = Math.round(Number(t.amount)) / 100;
  try {
    await Transaction.create({
      userId: customerId,
      type: 'wallet_fund',
      description: `Wallet funding via card/transfer (₦${amount.toLocaleString()})`,
      amount,
      status: 'success',
      reference: `paystack-${reference}`,
      metadata: { gateway: 'reseller_paystack', ownerId, paystackId: t.id, channel: t.channel, fees: (t.fees || 0) / 100 },
    });
  } catch (e: any) {
    if (e?.code === 11000) {
      const u = await User.findById(customerId).select('walletBalance').lean<any>();
      return { ok: true as const, alreadyCredited: true, amount, newBalance: u?.walletBalance ?? 0, customerId };
    }
    throw e;
  }
  const u = await User.findByIdAndUpdate(customerId, { $inc: { walletBalance: amount } }, { returnDocument: 'after' })
    .select('walletBalance')
    .lean<any>();
  return { ok: true as const, alreadyCredited: false, amount, newBalance: u?.walletBalance ?? 0, customerId };
}

/** Paystack signs webhooks with HMAC-SHA512 of the raw body using the secret key. */
export async function verifyWebhookSignature(ownerId: string, rawBody: string, signature: string | null) {
  if (!signature || !mongoose.isValidObjectId(ownerId)) return false;
  const secret = await ownerSecret(ownerId);
  if (!secret) return false;
  const crypto = await import('crypto');
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
