import { sweepStockAlerts } from '@/lib/stockAlerts';
import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import { verifyHstoraWebhookSignature } from '@/lib/hstora';
import dbConnect from '@/lib/mongodb';
import Transaction from '@/models/Transaction';
import HstoraPriceOverride from '@/models/HstoraPriceOverride';
import { sendTelegramMessage } from '@/lib/telegram';

// Receives real-time push notifications from HStora instead of relying
// purely on polling getAllProducts() - confirmed event types from their
// own docs: product.stock_changed, product.price_changed, order.created,
// order.delivered. Configure this URL (https://yourdomain.com/api/webhooks/hstora)
// in HStora's dashboard, and set HSTORA_WEBHOOK_SECRET to the value they
// give you there - it's a SEPARATE secret from your regular API key/secret.
export async function POST(request: Request) {
  const rawBody = await request.text();

  const timestamp = request.headers.get('x-hstore-webhook-timestamp') || '';
  const deliveryId = request.headers.get('x-hstore-delivery-id') || '';
  const eventId = request.headers.get('x-hstore-event-id') || '';
  const eventType = request.headers.get('x-hstore-webhook-event') || '';
  const signature = request.headers.get('x-hstore-webhook-signature') || '';

  if (!timestamp || !deliveryId || !eventId || !eventType || !signature) {
    return NextResponse.json({ error: 'Missing required webhook headers' }, { status: 400 });
  }

  // Reject stale deliveries - same 5-minute window HStora enforces on your
  // own outgoing requests, protects against a captured request being
  // replayed later.
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - parseInt(timestamp, 10)) > 300) {
    return NextResponse.json({ error: 'Webhook timestamp too old' }, { status: 400 });
  }

  let valid = false;
  try {
    valid = verifyHstoraWebhookSignature({ timestamp, deliveryId, eventId, eventType, rawBody, signature });
  } catch (e: any) {
    console.error('HStora webhook signature check failed to run:', e.message);
    return NextResponse.json({ error: 'Webhook verification not configured' }, { status: 500 });
  }

  if (!valid) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  // Always logged, regardless of event type - gives visibility into what
  // HStora is actually sending, useful for confirming real payload shapes
  // beyond what their docs show an example for.
  console.log(`HStora webhook received: ${eventType}`, JSON.stringify(payload.data || {}));

  try {
    await dbConnect();

    if (eventType === 'order.delivered') {
      // Best-effort: HStora's docs didn't show a real example payload for
      // this specific event, so this defensively checks a few plausible
      // field paths for the order's external_order_id and delivered
      // credentials rather than assuming one exact shape. If HStora's
      // real payload differs, this simply won't find a match and no
      // transaction gets updated - it won't error or corrupt anything.
      const externalOrderId =
        payload?.data?.order?.external_order_id || payload?.data?.external_order_id || null;
      const deliveredItems =
        payload?.data?.order?.delivery?.items || payload?.data?.delivery?.items || null;

      if (externalOrderId && Array.isArray(deliveredItems) && deliveredItems.length > 0) {
        // Matches the exact field name /api/logs/buy/route.ts stores at
        // purchase time, and stores delivered items in the same
        // "Account 1", "Account 2"... object shape it already uses for
        // accountData, rather than a differently-shaped field.
        const txn = await Transaction.findOne({ 'metadata.externalOrderId': externalOrderId });
        if (txn && !txn.metadata?.accountData) {
          const accountData = Object.fromEntries(deliveredItems.map((acc: string, i: number) => [`Account ${i + 1}`, acc]));
          txn.metadata = { ...(txn.metadata || {}), accountData, deliveredViaWebhook: true };
          await txn.save();
        }
      }
    }

    // Stock changed at the provider: check whether anyone is waiting on a
    // product that is back (the 10-minute cron does the same as a backstop).
    if (eventType === 'product.stock_changed') {
      runAfterResponse(() => sweepStockAlerts('account'));
    }

    // product.stock_changed: no local cache exists to invalidate yet
    // (getAllProducts() is always fetched fresh), so there's nothing to
    // DO with this right now beyond the log above - logged for
    // visibility, safe to extend later if a cache is added.

    if (eventType === 'product.price_changed') {
      // HStora's docs didn't show a real example payload for this
      // specific event either (only stock_changed had one) - same
      // defensive multi-path approach as order.delivered above: try a
      // few plausible field names, and if none match, just skip the
      // notification rather than guessing or erroring. Never blocks
      // returning success to HStora either way.
      const productId =
        payload?.data?.product_id ?? payload?.data?.product?.id ?? payload?.data?.id ?? null;
      const newPrice =
        payload?.data?.new_value ?? payload?.data?.new_price ?? payload?.data?.price ?? null;
      const oldPrice = payload?.data?.old_value ?? payload?.data?.old_price ?? null;
      const productName = payload?.data?.product_name ?? payload?.data?.name ?? null;

      if (productId !== null) {
        const override = await HstoraPriceOverride.findOne({ hstoraProductId: String(productId) })
          .select('customBasePrice productName')
          .lean();

        const priceLine =
          oldPrice !== null && newPrice !== null
            ? `${oldPrice} \u2192 ${newPrice}`
            : newPrice !== null
              ? `now ${newPrice}`
              : '(new value not included in this payload)';

        if (override) {
          // The important case - an admin-set override exists for this
          // product, so it may now be stale relative to HStora's real
          // current price. This is genuinely actionable, worth a
          // clearer, more urgent-looking message.
          await sendTelegramMessage(
            `\u26a0\ufe0f <b>HStora price changed - you have an override set</b>\n` +
              `${(override as any).productName || productName || `Product #${productId}`}\n` +
              `HStora's real price: ${priceLine}\n` +
              `Your override: \u20a6${(override as any).customBasePrice.toLocaleString()}\n` +
              `Check /admin/hstora-pricing to see if your override still makes sense.`
          );
        } else {
          await sendTelegramMessage(
            `\ud83d\udcb2 HStora price changed: ${productName || `Product #${productId}`}\n${priceLine}`
          );
        }
      }
    }
  } catch (e: any) {
    // A webhook handler should never fail loudly back to the sender for
    // an internal processing issue - HStora would just retry delivery,
    // and the log above already captured what came in for manual review.
    console.error('Error processing HStora webhook:', e.message);
  }

  return NextResponse.json({ success: true });
}
