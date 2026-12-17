import { maybeCheckProviderBalances } from '@/lib/providerBalances';
import { postReceipt, naira } from '@/lib/receipts';
import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import { createOrder as createHstoraOrder, getProduct as getHstoraProduct } from '@/lib/hstora';
import { isLogHidden } from '@/lib/logVisibility';
import { buyV2Log, isV2Id } from '@/lib/sammyLogs';
import { getUserId } from '@/lib/auth';
import { sendPushToUser } from '@/lib/webPush';
import { sendWebhook } from '@/lib/sendWebhook';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { panelCanSell, settlePanelSale } from '@/lib/panelSettlement';
import { cooldownResponse, handleProviderFailure } from '@/lib/providerCooldown';
import { creditReferralCommission } from '@/lib/referralCommission';
import { sendOrderConfirmationEmail } from '@/lib/email';
import HstoraPriceOverride from '@/models/HstoraPriceOverride';
import PanelItemPrice from '@/models/PanelItemPrice';
import crypto from 'crypto';

export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const { productId, amount } = await request.json();
  const qty = parseInt(String(amount)) || 1;
  if (!productId || qty <= 0) {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }

  const idStr = String(productId);
  if (!idStr.startsWith('buyacc2_') && !isV2Id(idStr)) {
    return NextResponse.json({ success: false, error: 'Unknown product source' }, { status: 400 });
  }
  const rawId = idStr.replace(/^buyacc2_/, '');

  const user = await User.findById(userId);
  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
  if (user.suspended) {
    return NextResponse.json({ success: false, error: 'Your account is suspended. Contact support.' }, { status: 403 });
  }

  // Logs V2 is bought through the supplier account, not HStora.
  if (isV2Id(idStr)) return buyV2Log(user, idStr, qty);

  let product;
  try {
    product = await getHstoraProduct(rawId);
  } catch {
    return NextResponse.json({ success: false, error: 'Product not found' }, { status: 400 });
  }
  if (await isLogHidden(product)) {
    return NextResponse.json({ success: false, error: 'This product is no longer available' }, { status: 400 });
  }

  if (typeof product.stock_available === 'number' && product.stock_available <= 0) {
    return NextResponse.json({ success: false, error: 'This product is out of stock' }, { status: 400 });
  }
  if (typeof product.stock_available === 'number' && qty > product.stock_available) {
    return NextResponse.json(
      { success: false, error: `Only ${product.stock_available} available - please lower the quantity` },
      { status: 400 }
    );
  }

  const baseUnitPrice = product.price;
  if (isNaN(baseUnitPrice) || baseUnitPrice <= 0) {
    return NextResponse.json({ success: false, error: 'Invalid product price' }, { status: 500 });
  }

  const markups = await getMarkups();
  // Trust HStora's own `currency` field rather than assuming USD - see the
  // matching fix in /api/logs/products.
  const override = await HstoraPriceOverride.findOne({ hstoraProductId: rawId }).select('customBasePrice').lean();
  const realCurrentPriceNgn =
    product.currency && product.currency.toUpperCase() !== 'USD'
      ? baseUnitPrice
      : toNgn(baseUnitPrice);
  // An override replaces the BASE price, but can never go below HStora's
  // real current price - if their wholesale price rises above a stale
  // override, the real (higher) price wins here automatically, so this
  // can never actually charge a customer less than what HStora is
  // currently being paid, regardless of how long ago the override was set.
  const baseUnitPriceNgn =
    (override as any)?.customBasePrice !== undefined
      ? Math.max((override as any).customBasePrice, realCurrentPriceNgn)
      : realCurrentPriceNgn;
  const unitPrice = computeMarkup(baseUnitPriceNgn, markups.accounts);
  // A panel customer pays a SECOND markup layer on top of our own - must
  // exactly match what /api/logs/products showed them.
  const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'logs');

  // A panel owner's own final price for this product takes priority
  // over everything else - used exactly as they set it (per unit, same
  // as every other price here), no markup stacked on top, per their
  // explicit request.
  const panelPrice = panelOwnerId
    ? await PanelItemPrice.findOne({ panelOwnerId, itemType: 'hstora', itemId: rawId }).select('finalPrice').lean()
    : null;
  const finalUnitPrice =
    panelPrice && (panelPrice as any).finalPrice !== undefined
      ? (panelPrice as any).finalPrice
      : applyPanelMarkup(unitPrice, panelPercent);
  const cost = finalUnitPrice * qty;
  const storeCost = unitPrice * qty;

  const cooling = await cooldownResponse('logs');
  if (cooling) return cooling;
  const panelGate = await panelCanSell(panelOwnerId, cost);
  if (!panelGate.ok) return NextResponse.json({ success: false, error: panelGate.error }, { status: 400 });

  const debited = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: cost } },
    { $inc: { walletBalance: -cost } },
    { returnDocument: 'after' }
  );

  if (!debited) {
    return NextResponse.json({ success: false, error: 'Insufficient funds' }, { status: 400 });
  }

  try {
    // HStore requires a stable external_order_id + Idempotency-Key per
    // purchase attempt - a fresh UUID here means a genuine retry from the
    // client creates a new order rather than colliding with a past one.
    const externalOrderId = `bestplug-${userId}-${crypto.randomUUID()}`;
    const result = await createHstoraOrder(rawId, qty, externalOrderId);

    const items = result.delivery?.items || [];
    const accountData =
      items.length === 1
        ? { Account: items[0] }
        : Object.fromEntries(items.map((acc, i) => [`Account ${i + 1}`, acc]));

    const txn = await Transaction.create({
      userId,
      type: 'account_purchase',
      description: `Bought ${qty} x ${product.name}`,
      amount: cost,
      status: 'success',
      metadata: {
        productId,
        source: 'buyacc2',
        productName: product.name,
        category: null,
        quantity: qty,
        accountData,
        externalOrderId,
      },
    });

    await creditReferralCommission({
      buyerId: userId,
      purchaseAmount: cost,
      buyerTransactionId: String(txn._id),
      description: `Bought ${qty} x ${product.name}`,
    });

    // Runs after the response is sent: a slow/failed email, push or webhook
    // never delays or breaks the purchase (debit and delivery already succeeded),
    // and Vercel keeps them alive until done.
    runAfterResponse(() => maybeCheckProviderBalances());
    runAfterResponse(
      () => postReceipt(userId, 'Logs', 'Your purchase was successful.', [
        ['Product', product.name],
        ['Quantity', qty],
        ['Order', String(txn._id)],
        ['Amount', naira(cost)],
      ], 'Your account details are on your Orders page. Never share them with anyone.'),
      () => sendOrderConfirmationEmail({
        to: user.email,
        productName: product.name,
        quantity: qty,
        amount: cost,
        orderId: String(txn._id),
      }),
      () => sendPushToUser(userId, {
        title: 'Purchase successful',
        body: `Your order for ${product.name} is ready.`,
        url: '/orders',
        tag: `log-${txn._id}`,
      }),
      () => sendWebhook(userId, 'account.purchased', {
        orderId: String(txn._id),
        productName: product.name,
        quantity: qty,
        amount: cost,
      })
    );

    await settlePanelSale({ panelOwnerId, customerPrice: cost, ourPrice: storeCost, description: `${product.name} x${qty}`, reference: `log-${txn._id}` });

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
    console.error('HStora purchase failed:', providerError?.message || providerError);
    return NextResponse.json(
      { success: false, error: 'This item could not be delivered right now - your wallet has been refunded.' },
      { status: 400 }
    );
  }
}
