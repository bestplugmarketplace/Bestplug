import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { upstreamRequest } from './sammyUpstream';
import { cleanProviderName, cleanProviderText } from './providerText';
import { maybeCheckProviderBalances } from '@/lib/providerBalances';
import { postReceipt, naira } from '@/lib/receipts';
import { runAfterResponse } from '@/lib/background';
import { sendPushToUser } from '@/lib/webPush';
import { sendWebhook } from '@/lib/sendWebhook';
import Transaction from '@/models/Transaction';
import User from '@/models/User';
import { getMarkups, computeMarkup } from '@/lib/pricing';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { panelCanSell, settlePanelSale } from '@/lib/panelSettlement';
import { cooldownResponse, handleProviderFailure } from '@/lib/providerCooldown';
import { creditReferralCommission } from '@/lib/referralCommission';
import { sendOrderConfirmationEmail } from '@/lib/email';

// "Logs V2": logs that are bought through the supplier's Developer API
// (the same supplier account that handles SMM). Product ids start with
// "buyacc3_". Only these ids are taken from the supplier's list - the
// site's own HStora logs ("buyacc2_") always come from its own HStora keys.

export const V2_PREFIX = 'buyacc3_';
export const V2_SECTION = 'Logs V2';

export interface V2Product {
  id: string; // full id, including the buyacc3_ prefix
  name: string;
  category: string;
  price: number; // supplier price per unit, in Naira
  stock: number | null;
  instructions?: string;
}

export function isV2Id(id: string): boolean {
  return id.startsWith(V2_PREFIX);
}

function toProduct(p: any): V2Product {
  const stock = typeof p?.stock === 'number' ? p.stock : p?.stock != null && p.stock !== '' ? Number(p.stock) : null;
  return {
    id: String(p.id),
    name: cleanProviderName(p.name, 'Product'),
    category: String(p.category || 'Other'),
    price: Number(p.price) || 0,
    stock: stock !== null && Number.isFinite(stock) ? stock : null,
    instructions: typeof p.instructions === 'string' ? (cleanProviderText(p.instructions) ?? '') : undefined,
  };
}

let listCache: { at: number; items: V2Product[] } | null = null;
const LIST_TTL_MS = 60_000;

/** All Logs V2 products (cached for a minute per server instance). */
export async function getV2Products(): Promise<V2Product[]> {
  if (listCache && Date.now() - listCache.at < LIST_TTL_MS) return listCache.items;
  const data = await upstreamRequest<{ products?: any[] }>('GET', '/api/logs/products', { timeoutMs: 25000 });
  const items = (Array.isArray(data?.products) ? data.products : [])
    .filter((p) => p && typeof p.id === 'string' && p.id.startsWith(V2_PREFIX))
    .map(toProduct)
    .filter((p) => p.price > 0 && (p.stock === null || p.stock > 0));
  listCache = { at: Date.now(), items };
  return items;
}

/** One Logs V2 product, with its buyer instructions. Null if it no longer exists. */
export async function getV2Product(id: string): Promise<V2Product | null> {
  if (!isV2Id(id) || !/^[A-Za-z0-9_\-]{1,80}$/.test(id)) return null;
  const data = await upstreamRequest<{ product?: any }>('GET', `/api/logs/products/${id}`);
  return data?.product ? toProduct(data.product) : null;
}

/**
 * Sell one Logs V2 product: charge the customer's wallet (supplier price +
 * this site's markup), buy it from the supplier, deliver the account(s).
 * The customer is refunded automatically if the supplier cannot deliver.
 * Caller has already connected to the database and loaded `user`.
 */
export async function buyV2Log(user: any, productId: string, qty: number) {
  const userId = String(user._id);

  let product: V2Product | null = null;
  try {
    product = await getV2Product(productId);
  } catch {
    product = null;
  }
  if (!product) return NextResponse.json({ success: false, error: 'Product not found' }, { status: 400 });

  if (product.stock !== null && product.stock <= 0) {
    return NextResponse.json({ success: false, error: 'This product is out of stock' }, { status: 400 });
  }
  if (product.stock !== null && qty > product.stock) {
    return NextResponse.json(
      { success: false, error: `Only ${product.stock} available - please lower the quantity` },
      { status: 400 },
    );
  }
  if (!(product.price > 0)) {
    return NextResponse.json({ success: false, error: 'Invalid product price' }, { status: 500 });
  }

  const markups = await getMarkups();
  const unitPrice = computeMarkup(product.price, markups.accounts);
  const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'logs');
  const finalUnitPrice = applyPanelMarkup(unitPrice, panelPercent);
  const cost = finalUnitPrice * qty;
  const storeCost = unitPrice * qty;

  const cooling = await cooldownResponse('logs');
  if (cooling) return cooling;
  const panelGate = await panelCanSell(panelOwnerId, cost);
  if (!panelGate.ok) return NextResponse.json({ success: false, error: panelGate.error }, { status: 400 });

  const debited = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: cost } },
    { $inc: { walletBalance: -cost } },
    { returnDocument: 'after' },
  );
  if (!debited) {
    return NextResponse.json({ success: false, error: 'Insufficient funds' }, { status: 400 });
  }

  try {
    const result = await upstreamRequest<any>('POST', '/api/logs/buy', {
      body: { productId, amount: qty },
      timeoutMs: 40000,
    });
    const accountData = result?.accountData;
    if (!accountData || typeof accountData !== 'object' || Object.keys(accountData).length === 0) {
      console.error('Logs V2 purchase returned no account data for', productId);
      throw new Error('No account data returned');
    }
    // The upstream price can change between listing and buying; invalidate
    // the cached list so the next view is fresh.
    listCache = null;

    const txn = await Transaction.create({
      userId,
      type: 'account_purchase',
      description: `Bought ${qty} x ${product.name}`,
      amount: cost,
      status: 'success',
      metadata: {
        productId,
        source: 'buyacc3',
        productName: product.name,
        category: null,
        quantity: qty,
        accountData,
        externalOrderId: `bp-${userId}-${crypto.randomUUID()}`,
      },
    });

    await creditReferralCommission({
      buyerId: userId,
      purchaseAmount: cost,
      buyerTransactionId: String(txn._id),
      description: `Bought ${qty} x ${product.name}`,
    });

    runAfterResponse(() => maybeCheckProviderBalances());
    runAfterResponse(
      () => postReceipt(userId, 'Logs', 'Your purchase was successful.', [
        ['Product', product!.name],
        ['Quantity', qty],
        ['Order', String(txn._id)],
        ['Amount', naira(cost)],
      ], 'Your account details are on your Orders page. Never share them with anyone.'),
      () => sendOrderConfirmationEmail({
        to: user.email,
        productName: product!.name,
        quantity: qty,
        amount: cost,
        orderId: String(txn._id),
      }),
      () => sendPushToUser(userId, {
        title: 'Purchase successful',
        body: `Your order for ${product!.name} is ready.`,
        url: '/orders',
        tag: `log-${txn._id}`,
      }),
      () => sendWebhook(userId, 'account.purchased', {
        orderId: String(txn._id),
        productName: product!.name,
        quantity: qty,
        amount: cost,
      }),
    );

    await settlePanelSale({
      panelOwnerId,
      customerPrice: cost,
      ourPrice: storeCost,
      description: `${product.name} x${qty}`,
      reference: `log-${txn._id}`,
    });

    return NextResponse.json({
      success: true,
      message: 'Purchase successful!',
      accountData,
      newBalance: debited.walletBalance,
      orderId: String(txn._id),
    });
  } catch (providerError: any) {
    await User.findByIdAndUpdate(userId, { $inc: { walletBalance: cost } });
    const coolResp = await handleProviderFailure('logs', providerError);
    if (coolResp) return coolResp;
    console.error('Logs V2 purchase failed:', providerError?.message || providerError);
    return NextResponse.json(
      { success: false, error: 'This item could not be delivered right now - your wallet has been refunded.' },
      { status: 400 },
    );
  }
}
