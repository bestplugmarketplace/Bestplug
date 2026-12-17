import dbConnect from './mongodb';
import PriceAlert from '@/models/PriceAlert';
import { sendPushToUser } from './webPush';
import { postReceipt, naira } from './receipts';

// Price-drop alerts for logs products. Prices are the main-store customer
// price (what /api/logs/products shows to everyone). An alert fires once
// the price is at least 2% below what it was when the customer subscribed.

export const MAX_PRICE_ALERTS = 20;
const MIN_DROP = 0.02;

/** Main-store price of every logs product, from the same code the shop uses. */
async function currentPrices(): Promise<Map<string, { price: number; name: string }>> {
  const { GET } = await import('@/app/api/logs/products/route');
  const res = await GET(new Request('https://internal.local/api/logs/products'));
  const d: any = await res.json().catch(() => ({}));
  const map = new Map<string, { price: number; name: string }>();
  for (const p of d?.products || []) map.set(String(p.id), { price: Number(p.price), name: p.name });
  return map;
}

export async function watching(userId: string, productId: string) {
  await dbConnect();
  return !!(await PriceAlert.exists({ userId, productId }));
}

export async function subscribePrice(userId: string, productId: string) {
  if (!/^buyacc2_\d{1,12}$/.test(productId)) return { ok: false as const, error: 'Price alerts are for logs products' };
  await dbConnect();
  const exists = await PriceAlert.exists({ userId, productId });
  if (!exists && (await PriceAlert.countDocuments({ userId })) >= MAX_PRICE_ALERTS) {
    return { ok: false as const, error: `You can watch up to ${MAX_PRICE_ALERTS} prices` };
  }
  const p = (await currentPrices()).get(productId);
  if (!p) return { ok: false as const, error: 'Product not found' };
  await PriceAlert.updateOne(
    { userId, productId },
    { $set: { price: p.price, name: String(p.name).slice(0, 200) }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true },
  );
  return { ok: true as const, price: p.price };
}

export async function unsubscribePrice(userId: string, productId: string) {
  await dbConnect();
  await PriceAlert.deleteOne({ userId, productId });
}

/** Cron: notify everyone whose watched product got cheaper. */
export async function sweepPriceAlerts() {
  await dbConnect();
  const ids: string[] = await PriceAlert.distinct('productId');
  if (!ids.length) return { watched: 0, sent: 0 };
  const prices = await currentPrices();
  let sent = 0;
  for (const productId of ids) {
    const now = prices.get(productId);
    if (!now) continue;
    // Claim each alert atomically so overlapping runs can't double-send.
    for (let i = 0; i < 300; i++) {
      const a = await PriceAlert.findOneAndDelete({ productId, price: { $gt: now.price / (1 - MIN_DROP) - 0.0001 } }).lean<any>();
      if (!a) break;
      sent++;
      const uid = String(a.userId);
      await Promise.allSettled([
        sendPushToUser(uid, {
          title: '📉 Price dropped',
          body: `${a.name}: ${naira(a.price)} → ${naira(now.price)}`,
          url: `/accounts/${productId}`,
          tag: `price-${productId}`,
        }),
        postReceipt(uid, 'Logs', 'Good news - a product you are watching just got cheaper.', [
          ['Product', a.name],
          ['Was', naira(a.price)],
          ['Now', naira(now.price)],
        ], 'Open the Logs page to buy it before stock runs out.'),
      ]);
    }
  }
  return { watched: ids.length, sent };
}
