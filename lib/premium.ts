import mongoose from 'mongoose';
import dbConnect from './mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import PremiumProduct from '@/models/PremiumProduct';
import { getPanelMarkup, applyPanelMarkup } from './panelPricing';
import { panelCanSell, settlePanelSale } from './panelSettlement';
import { creditReferralCommission } from './referralCommission';
import { sendPushToUser } from './webPush';
import { sendTelegramMessage } from './telegram';
import { runAfterResponse } from './background';
import { PREMIUM_STARTER, RETIRED_SLUGS } from './premiumCatalog';
import { postReceipt, naira } from './receipts';

// Premium & Coins: customer pays from wallet, order waits as "pending",
// admin delivers by hand and marks it done, or refunds it.

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Products customers can buy, with this customer's price (panel markup included). */
export async function listForCustomer(userId: string | null) {
  await ensureDefaults();
  const { percent } = await getPanelMarkup(userId, 'premium');
  const products = await PremiumProduct.find({ active: true }).sort({ sort: 1, app: 1 }).lean();
  return products
    .map((p: any) => ({
      id: String(p._id),
      slug: p.slug,
      app: p.app,
      icon: p.icon,
      kind: p.kind,
      title: p.title,
      description: p.description || '',
      recipientLabel: p.recipientLabel,
      recipientPlaceholder: p.recipientPlaceholder || '',
      recipientHelp: p.recipientHelp || '',
      deliveryTime: p.deliveryTime || '',
      quoteOnly: !!p.quoteOnly,
      options: (p.options || [])
        .filter((o: any) => o.active && (p.quoteOnly || o.price > 0))
        .map((o: any) => ({
          id: String(o._id),
          label: o.label,
          price: p.quoteOnly ? null : round2(applyPanelMarkup(o.price, percent)),
        })),
    }))
    .filter((p) => p.options.length > 0);
}

export async function placeOrder(userId: string, body: { productId?: string; optionId?: string; recipient?: string; note?: string }) {
  const recipient = String(body.recipient || '').trim().slice(0, 120);
  const note = String(body.note || '').trim().slice(0, 300);
  if (!mongoose.isValidObjectId(body.productId) || !mongoose.isValidObjectId(body.optionId)) {
    return { ok: false as const, status: 400, error: 'Choose a product and a plan' };
  }
  if (recipient.length < 2) return { ok: false as const, status: 400, error: 'Enter who should receive it' };
  if (/password|passcode|pin\b/i.test(note)) {
    return { ok: false as const, status: 400, error: 'Never share passwords or PINs in the note.' };
  }

  await dbConnect();
  const [user, product] = await Promise.all([
    User.findById(userId).select('suspended email name'),
    PremiumProduct.findOne({ _id: body.productId, active: true }).lean<any>(),
  ]);
  if (!user) return { ok: false as const, status: 404, error: 'User not found' };
  if (user.suspended) return { ok: false as const, status: 403, error: 'Your account is suspended. Contact support.' };
  if (product?.quoteOnly) return { ok: false as const, status: 400, error: 'This item is priced on request - tap "Request price".' };
  const option = product?.options?.find((o: any) => String(o._id) === String(body.optionId) && o.active && o.price > 0);
  if (!product || !option) return { ok: false as const, status: 400, error: 'That plan is not available right now' };

  const { percent, panelOwnerId } = await getPanelMarkup(userId, 'premium');
  const ourPrice = round2(option.price);
  const price = round2(applyPanelMarkup(ourPrice, percent));

  const gate = await panelCanSell(panelOwnerId, price);
  if (!gate.ok) return { ok: false as const, status: 400, error: gate.error };

  const debited = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: price } },
    { $inc: { walletBalance: -price } },
    { returnDocument: 'after' },
  ).select('walletBalance');
  if (!debited) return { ok: false as const, status: 400, error: 'Insufficient balance - please fund your wallet' };

  const description = `${product.title} - ${option.label} → ${recipient}`;
  let txn;
  try {
    txn = await Transaction.create({
      userId,
      type: 'premium_order',
      description,
      amount: price,
      status: 'pending',
      metadata: {
        productId: String(product._id),
        app: product.app,
        title: product.title,
        icon: product.icon,
        optionId: String(option._id),
        optionLabel: option.label,
        recipientLabel: product.recipientLabel,
        recipient,
        note,
        ourPrice,
        panelOwnerId: panelOwnerId || null,
      },
    });
  } catch (e) {
    await User.updateOne({ _id: userId }, { $inc: { walletBalance: price } });
    throw e;
  }

  runAfterResponse(() =>
    sendTelegramMessage(
      `💎 New Premium order ₦${price.toLocaleString()}\n${product.title} - ${option.label}\n${product.recipientLabel}: ${recipient}` +
        (note ? `\nNote: ${note}` : '') +
        `\nCustomer: ${user.email}\nDeliver in Admin → Premium Orders.`,
    ),
  );

  return { ok: true as const, orderId: String(txn._id), price, newBalance: debited.walletBalance };
}

export async function myOrders(userId: string) {
  await dbConnect();
  const rows = await Transaction.find({ userId, type: 'premium_order' }).sort({ createdAt: -1 }).limit(50).lean<any[]>();
  return rows.map((t) => ({
    id: String(t._id),
    title: t.metadata?.title,
    icon: t.metadata?.icon,
    option: t.metadata?.optionLabel,
    recipient: t.metadata?.recipient,
    amount: t.amount,
    status: t.status,
    message: t.metadata?.adminMessage || '',
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));
}

/** Admin marks an order delivered. Only a pending order can change. */
export async function deliverOrder(orderId: string, message: string) {
  await dbConnect();
  const txn = await Transaction.findOneAndUpdate(
    { _id: orderId, type: 'premium_order', status: 'pending' },
    { $set: { status: 'success', 'metadata.adminMessage': message.slice(0, 500), 'metadata.deliveredAt': new Date() } },
    { returnDocument: 'after' },
  ).lean<any>();
  if (!txn) return { ok: false as const, error: 'Order not found or already handled' };

  const m = txn.metadata || {};
  await settlePanelSale({
    panelOwnerId: m.panelOwnerId || null,
    customerPrice: txn.amount,
    ourPrice: m.ourPrice ?? txn.amount,
    description: `${m.title} - ${m.optionLabel}`,
    reference: `premium-${txn._id}`,
  });
  await creditReferralCommission({
    buyerId: String(txn.userId),
    purchaseAmount: txn.amount,
    buyerTransactionId: String(txn._id),
    description: `${m.title} - ${m.optionLabel}`,
  }).catch(() => {});
  runAfterResponse(
    () =>
      postReceipt(String(txn.userId), 'Premium & Coins', `Your ${m.title} has been delivered.`, [
        ['Plan', m.optionLabel],
        [m.recipientLabel || 'Recipient', m.recipient],
        ['Order', String(txn._id)],
        ['Amount', naira(txn.amount)],
        ['Note', message],
      ]),
    () =>
    sendPushToUser(String(txn.userId), {
      title: `✅ ${m.title} delivered`,
      body: message || `${m.optionLabel} sent to ${m.recipient}.`,
      url: '/premium',
      tag: `premium-${txn._id}`,
    }),
  );
  return { ok: true as const };
}

/** Admin refunds a pending order back to the customer's wallet. */
export async function refundOrder(orderId: string, reason: string) {
  await dbConnect();
  const txn = await Transaction.findOneAndUpdate(
    { _id: orderId, type: 'premium_order', status: 'pending' },
    { $set: { status: 'refunded', 'metadata.adminMessage': reason.slice(0, 500), 'metadata.refundedAt': new Date() } },
    { returnDocument: 'after' },
  ).lean<any>();
  if (!txn) return { ok: false as const, error: 'Order not found or already handled' };
  await User.updateOne({ _id: txn.userId }, { $inc: { walletBalance: txn.amount } });
  const m = txn.metadata || {};
  runAfterResponse(
    () =>
      postReceipt(String(txn.userId), 'Refund', `Your ${m.title} order was refunded to your wallet.`, [
        ['Plan', m.optionLabel],
        ['Order', String(txn._id)],
        ['Refunded', naira(txn.amount)],
        ['Reason', reason],
      ], 'Questions? Reply here and our team will help.'),
    () =>
    sendPushToUser(String(txn.userId), {
      title: `↩️ ${m.title} refunded`,
      body: `₦${Number(txn.amount).toLocaleString()} is back in your wallet.${reason ? ` ${reason}` : ''}`,
      url: '/premium',
      tag: `premium-${txn._id}`,
    }),
  );
  return { ok: true as const };
}

export async function adminOrders(status: string) {
  await dbConnect();
  const q: any = { type: 'premium_order' };
  if (['pending', 'success', 'refunded'].includes(status)) q.status = status;
  const rows = await Transaction.find(q).sort({ createdAt: status === 'pending' ? 1 : -1 }).limit(200).populate('userId', 'name email').lean<any[]>();
  return rows.map((t) => ({
    id: String(t._id),
    customer: t.userId ? { name: t.userId.name, email: t.userId.email } : null,
    title: t.metadata?.title,
    icon: t.metadata?.icon,
    option: t.metadata?.optionLabel,
    recipientLabel: t.metadata?.recipientLabel,
    recipient: t.metadata?.recipient,
    note: t.metadata?.note || '',
    amount: t.amount,
    ourPrice: t.metadata?.ourPrice ?? t.amount,
    viaPanel: !!t.metadata?.panelOwnerId,
    status: t.status,
    message: t.metadata?.adminMessage || '',
    createdAt: t.createdAt,
  }));
}

/** Deletes products for apps that need the customer's login (see RETIRED_SLUGS). */
export async function removeRetiredProducts() {
  await dbConnect();
  const r = await PremiumProduct.deleteMany({ slug: { $in: RETIRED_SLUGS } });
  return r.deletedCount || 0;
}

/** Adds any starter apps that don't exist yet (never overwrites your edits). */
export async function seedStarter() {
  await removeRetiredProducts();
  let added = 0;
  for (const s of PREMIUM_STARTER) {
    const { slug, prices, options, quoteOnly, ...rest } = s;
    const r = await PremiumProduct.updateOne(
      { slug },
      {
        $setOnInsert: {
          ...rest,
          quoteOnly: !!quoteOnly,
          seedVersion: 2,
          options: options.map((label, i) => ({ label, price: prices?.[i] ?? 0, active: true })),
          active: true,
        },
      },
      { upsert: true },
    );
    if (r.upsertedCount) added++;
  }
  // One-time update (v2, Nov 2026) of starter apps saved earlier: Telegram
  // Premium gets the official 3/6/12-month prices, every other starter app
  // becomes "request a price". Runs once per product; later admin edits stay.
  for (const s of PREMIUM_STARTER) {
    const doc = await PremiumProduct.findOne({ slug: s.slug, $or: [{ seedVersion: { $exists: false } }, { seedVersion: { $lt: 2 } }] }).select('options quoteOnly seedVersion');
    if (!doc) continue;
    if (s.prices) {
      doc.options = s.options.map((label, i) => ({ label, price: s.prices![i] ?? 0, active: true })) as any;
      doc.quoteOnly = false;
    } else if (s.quoteOnly) doc.quoteOnly = true;
    doc.seedVersion = 2;
    await doc.save();
  }
  return added;
}

let defaultsDone = false;
/** Once per server instance: make sure the starter apps exist. */
export async function ensureDefaults() {
  await dbConnect();
  if (defaultsDone) return;
  defaultsDone = true;
  try {
    await seedStarter();
  } catch (e) {
    defaultsDone = false;
    console.error('Premium defaults failed:', e instanceof Error ? e.message : e);
  }
}

/** Customer asks for a price on a quote-only item: opens a support ticket. */
export async function requestQuote(userId: string, body: { productId?: string; optionId?: string; recipient?: string; note?: string }) {
  const recipient = String(body.recipient || '').trim().slice(0, 120);
  const note = String(body.note || '').trim().slice(0, 300);
  if (!mongoose.isValidObjectId(body.productId)) return { ok: false as const, status: 400, error: 'Choose a product' };
  if (recipient.length < 2) return { ok: false as const, status: 400, error: 'Enter who should receive it' };
  if (/password|passcode|pin\b/i.test(note)) return { ok: false as const, status: 400, error: 'Never share passwords or PINs.' };
  await dbConnect();
  const [user, product] = await Promise.all([
    User.findById(userId).select('email name'),
    PremiumProduct.findOne({ _id: body.productId, active: true }).lean<any>(),
  ]);
  if (!user || !product) return { ok: false as const, status: 404, error: 'Not available' };
  const option = product.options?.find((o: any) => String(o._id) === String(body.optionId));
  const plan = option?.label || 'Not chosen';

  const Ticket = (await import('@/models/Ticket')).default;
  const ticket = await Ticket.create({
    userId,
    subject: `💎 Price quote: ${product.title} - ${plan}`,
    status: 'pending',
    messages: [
      {
        sender: 'user',
        message: [`Please quote me a price for:`, '', `Item: ${product.title}`, `Plan: ${plan}`, `${product.recipientLabel}: ${recipient}`, ...(note ? [`Note: ${note}`] : [])].join('\n'),
      },
    ],
  });
  runAfterResponse(() =>
    sendTelegramMessage(
      `💎 Price quote request\n${product.title} - ${plan}\n${product.recipientLabel}: ${recipient}` +
        (note ? `\nNote: ${note}` : '') +
        `\nCustomer: ${user.email}\nTicket ID: ${ticket._id}\n\n<i>Reply directly to this message to answer the customer.</i>`,
    ),
  );
  return { ok: true as const, ticketId: String(ticket._id) };
}
