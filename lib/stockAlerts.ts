import mongoose from 'mongoose';
import CatalogProduct from '@/models/CatalogProduct';
import StockAlert from '@/models/StockAlert';
import { getVisibleProducts as getHstoraProducts } from '@/lib/logVisibility';
import { getStockMap, getStock } from '@/lib/getProductStock';
import { cleanProviderName } from '@/lib/providerText';
import User from '@/models/User';
import { sendPushToUser } from '@/lib/webPush';
import { sendBackInStockEmail } from '@/lib/email';
import { SITE_URL } from '@/lib/brand';

export const MAX_ALERTS_PER_USER = 20;
export type AlertType = 'account' | 'catalog';

export interface ResolvedProduct {
  name: string;
  stock: number | null; // null = the provider doesn't report a number
}

const ACCOUNT_ID_RE = /^buyacc2_(\d{1,12})$/;

/**
 * Look a product up on the server (never trust a name or stock sent by the
 * browser). Returns null if the product doesn't exist; throws if the
 * provider list can't be loaded right now.
 */
export async function resolveProduct(type: AlertType, productId: string): Promise<ResolvedProduct | null> {
  if (type === 'account') {
    const m = ACCOUNT_ID_RE.exec(productId);
    if (!m) return null;
    const listing = (await getHstoraProducts()).find((l) => String(l.id) === m[1]);
    if (!listing) return null;
    const stock = (listing as any).stock_available;
    return { name: cleanProviderName(listing.name, 'Product'), stock: typeof stock === 'number' ? stock : null };
  }
  if (!mongoose.isValidObjectId(productId)) return null;
  const product = await CatalogProduct.findOne({ _id: productId, approvalStatus: 'approved' })
    .select('name productType physicalStock')
    .lean<any>();
  if (!product) return null;
  const stockMap = await getStockMap([product]);
  return { name: product.name, stock: getStock(product, stockMap) };
}

export type SubscribeResult =
  | { ok: true; name: string }
  | { ok: false; reason: 'not_found' | 'in_stock' | 'limit' };

/** Save a "notify me" request. Safe to call twice: the second call changes nothing. */
export async function subscribe(userId: string, type: AlertType, productId: string): Promise<SubscribeResult> {
  const product = await resolveProduct(type, productId);
  if (!product) return { ok: false, reason: 'not_found' };
  // Only a known zero counts as sold out; "unknown stock" products can be bought, so no alert is needed.
  if (product.stock !== 0) return { ok: false, reason: 'in_stock' };

  const existing = await StockAlert.exists({ userId, type, productId });
  if (!existing && (await StockAlert.countDocuments({ userId })) >= MAX_ALERTS_PER_USER) {
    return { ok: false, reason: 'limit' };
  }
  await StockAlert.updateOne(
    { userId, type, productId },
    { $setOnInsert: { userId, type, productId, name: product.name.slice(0, 200), createdAt: new Date() } },
    { upsert: true }
  );
  return { ok: true, name: product.name };
}

export async function unsubscribe(userId: string, type: AlertType, productId: string) {
  await StockAlert.deleteOne({ userId, type, productId });
}

export async function listAlerts(userId: string) {
  const rows = await StockAlert.find({ userId }).sort({ createdAt: -1 }).select('productId type name createdAt').lean<any[]>();
  return rows.map((r) => ({ productId: r.productId, type: r.type, name: r.name, createdAt: r.createdAt }));
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

const SITE = SITE_URL;
const MAX_PER_PRODUCT_PER_RUN = 300;

/**
 * Tell everyone waiting on one product that it's back. Each request is
 * removed BEFORE its message is sent, so two overlapping runs can never
 * message the same person twice (the trade-off: if a send fails, that one
 * alert is not retried).
 */
async function notifyProduct(type: AlertType, productId: string, name: string): Promise<number> {
  const url = `${SITE}/accounts/${encodeURIComponent(productId)}`;
  let sent = 0;
  while (sent < MAX_PER_PRODUCT_PER_RUN) {
    const claimed = await StockAlert.findOneAndDelete({ type, productId }).lean<any>();
    if (!claimed) break;
    sent++;
    const userId = String(claimed.userId);
    const user = await User.findById(userId).select('email').lean<any>();
    await Promise.allSettled([
      sendPushToUser(userId, {
        title: 'Back in stock',
        body: `${name} is available again.`,
        url: `/accounts/${productId}`,
        tag: `stock-${productId}`,
      }),
      user?.email ? sendBackInStockEmail({ to: user.email, productName: name, productUrl: url }) : Promise.resolve(),
    ]);
  }
  return sent;
}

/**
 * Check every product someone is waiting on and send alerts for the ones
 * that have stock again. Only looks at products with at least one request,
 * so it stays cheap. Safe to run often and from several places at once.
 */
export async function sweepStockAlerts(only?: AlertType): Promise<{ watched: number; restocked: number; sent: number }> {
  const pairs: { _id: { type: AlertType; productId: string } }[] = await StockAlert.aggregate([
    ...(only ? [{ $match: { type: only } }] : []),
    { $group: { _id: { type: '$type', productId: '$productId' } } },
    { $limit: 1000 },
  ]);
  const back: { type: AlertType; productId: string; name: string }[] = [];

  const accountIds = pairs.filter((p) => p._id.type === 'account').map((p) => p._id.productId);
  if (accountIds.length) {
    try {
      const byId = new Map<string, any>();
      for (const l of await getHstoraProducts()) byId.set(`buyacc2_${l.id}`, l);
      for (const id of accountIds) {
        const l = byId.get(id);
        // Only a positive stock number counts. A product that vanished, or whose
        // stock is unknown, is left waiting rather than announced by guesswork.
        if (l && typeof l.stock_available === 'number' && l.stock_available > 0) {
          back.push({ type: 'account', productId: id, name: cleanProviderName(l.name, 'Product') });
        }
      }
    } catch (e: any) {
      console.error('[stock-alerts] provider list unavailable, skipping account alerts this run:', e?.message || e);
    }
  }

  const catalogIds = pairs
    .filter((p) => p._id.type === 'catalog' && mongoose.isValidObjectId(p._id.productId))
    .map((p) => p._id.productId);
  if (catalogIds.length) {
    const products = await CatalogProduct.find({ _id: { $in: catalogIds }, approvalStatus: 'approved' })
      .select('name productType physicalStock')
      .lean<any[]>();
    const stockMap = await getStockMap(products);
    for (const p of products) {
      if (getStock(p, stockMap) > 0) back.push({ type: 'catalog', productId: String(p._id), name: p.name });
    }
  }

  let sent = 0;
  for (const b of back) {
    try {
      sent += await notifyProduct(b.type, b.productId, b.name);
    } catch (e: any) {
      console.error('[stock-alerts] notify failed for', b.productId, e?.message || e);
    }
  }
  return { watched: pairs.length, restocked: back.length, sent };
}
