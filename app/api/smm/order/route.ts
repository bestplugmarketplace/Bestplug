import { maybeCheckProviderBalances } from '@/lib/providerBalances';
import { postReceipt, naira } from '@/lib/receipts';
import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import { boostproviderRequest } from '@/lib/boostprovider';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';
import { sendPushToUser } from '@/lib/webPush';
import { sendWebhook } from '@/lib/sendWebhook';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { panelCanSell, settlePanelSale } from '@/lib/panelSettlement';
import { cooldownResponse, handleProviderFailure } from '@/lib/providerCooldown';
import { SMM_AVAILABLE, SMM_UNAVAILABLE_MESSAGE } from '@/lib/smmAvailability';
import { creditReferralCommission } from '@/lib/referralCommission';

export async function POST(request: Request) {
  if (!SMM_AVAILABLE) {
    return NextResponse.json({ error: SMM_UNAVAILABLE_MESSAGE }, { status: 503 });
  }

  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Please login' }, { status: 401 });

  const { service, link, quantity, runs, interval } = await request.json();
  const qty = parseInt(String(quantity));
  if (!service || !link || isNaN(qty) || qty <= 0) {
    return NextResponse.json({ error: 'Invalid order details' }, { status: 400 });
  }

  // Drip-feed is optional - spreads delivery across multiple smaller
  // "runs" over time instead of all at once, which looks more natural.
  // Both fields are required together (JAP rejects one without the
  // other) - only passed through if the customer actually chose to use it.
  const numericRuns = runs !== undefined && runs !== null && runs !== '' ? parseInt(String(runs), 10) : undefined;
  const numericInterval = interval !== undefined && interval !== null && interval !== '' ? parseInt(String(interval), 10) : undefined;
  const useDripFeed = !!numericRuns && !!numericInterval && numericRuns > 1 && numericInterval > 0;
  if ((numericRuns && !numericInterval) || (!numericRuns && numericInterval)) {
    return NextResponse.json({ error: 'Drip-feed needs both a run count and an interval' }, { status: 400 });
  }

  const user = await User.findById(userId);
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  if (user.suspended) return NextResponse.json({ error: 'Your account is suspended. Contact support.' }, { status: 403 });

  try {
    const services = await boostproviderRequest('services');
    const selectedService = services.find((s: any) => s.service === parseInt(service));

    if (!selectedService) {
      return NextResponse.json({ error: 'Invalid service' }, { status: 400 });
    }

    // JAP charges in USD - convert to NGN first (same rate used across the
    // whole app), then apply the markup on top of the NGN amount.
    const baseCostUsd = (selectedService.rate * qty) / 1000;
    const baseCostNgn = toNgn(baseCostUsd);
    const markups = await getMarkups();
    const storeCost = computeMarkup(baseCostNgn, markups.smm);

    // A panel customer pays a SECOND markup layer on top of our own -
    // must exactly match what /api/smm/services showed them.
    const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'smm');
    const markedCost = applyPanelMarkup(storeCost, panelPercent);

    // A personal discount reduces the price the customer actually sees
    // and pays, right here - not a silent wallet credit-back after a
    // full-price charge, so they can visibly see they're on a discount,
    // matching what /api/smm/services already shows them before they buy.
    const buyerForDiscount = await User.findById(userId).select('personalDiscountPercent');
    const discountPercent = buyerForDiscount?.personalDiscountPercent || 0;
    const cost = discountPercent > 0 ? Math.round(markedCost * (1 - discountPercent / 100) * 100) / 100 : markedCost;

    if (isNaN(cost) || cost <= 0) {
      return NextResponse.json({ error: 'Invalid cost calculation' }, { status: 500 });
    }

    // Atomic check-and-deduct so two concurrent orders can never both pass
    // the balance check against the same starting balance (the previous
    // read-then-save pattern allowed exactly that double-spend).
    const cooling = await cooldownResponse('smm');
    if (cooling) return cooling;
    const panelGate = await panelCanSell(panelOwnerId, cost);
    if (!panelGate.ok) return NextResponse.json({ success: false, error: panelGate.error }, { status: 400 });

    const debited = await User.findOneAndUpdate(
      { _id: userId, walletBalance: { $gte: cost } },
      { $inc: { walletBalance: -cost } },
      { returnDocument: 'after' }
    );

    if (!debited) {
      return NextResponse.json({ error: 'Insufficient funds' }, { status: 400 });
    }

    // Place order with the provider. If this fails, refund immediately.
    let order;
    try {
      order = await boostproviderRequest('add', {
        service,
        link,
        quantity: qty.toString(),
        ...(useDripFeed ? { runs: String(numericRuns), interval: String(numericInterval) } : {}),
      });
    } catch (providerError: any) {
      await User.findByIdAndUpdate(userId, { $inc: { walletBalance: cost } });
      const coolResp = await handleProviderFailure('smm', providerError);
      if (coolResp) return coolResp;
      console.error('Upstream provider error:', providerError.message || providerError);
      return NextResponse.json({ error: 'Order failed - your wallet has been refunded.' }, { status: 400 });
    }

    // Declared outside the try block (and returned, below, even if it
    // stays null) so a caller - including an external reseller placing
    // this order through the public API - always gets back the one id
    // that /api/smm/status and /api/smm/refill both require, as long as
    // the transaction record was actually created.
    let txnId: string | null = null;
    try {
      const txn = await Transaction.create({
        userId,
        type: 'smm',
        description: `SMM order: ${selectedService.name || service} x${qty}${useDripFeed ? ` (drip-feed: ${numericRuns} runs)` : ''}`,
        amount: cost,
        status: 'success',
        activationId: String(order.order),
        metadata: {
          serviceId: service,
          serviceName: selectedService.name || null,
          quantity: qty,
          link: String(link).slice(0, 500),
          dripFeed: useDripFeed ? { runs: numericRuns, interval: numericInterval } : null,
          refillEligible: !!selectedService.refill,
        },
      });
      txnId = String(txn._id);

      await creditReferralCommission({
        buyerId: userId,
        purchaseAmount: cost,
        buyerTransactionId: txnId,
        description: `SMM order: ${selectedService.name || service}`,
      });
    } catch (txError) {
      console.error('Failed to record SMM transaction after successful order:', txError);
      // The order already went through with the provider; refunding here
      // would let the user get the service for free, so we only log this
      // for manual reconciliation rather than refunding.
    }

    await settlePanelSale({ panelOwnerId, customerPrice: cost, ourPrice: storeCost, description: `${selectedService.name || service} x${qty}`, reference: `smm-${order.order}` });

    runAfterResponse(() => maybeCheckProviderBalances());
    runAfterResponse(
      () => postReceipt(userId, 'Boosting', 'Your boosting order has been placed successfully.', [
        ['Service', selectedService.name || service],
        ['Link', link],
        ['Quantity', qty.toLocaleString()],
        ['Order', String(order.order)],
        ['Amount', naira(cost)],
      ], 'Delivery has started. Check progress anytime on your Orders page.'),
      () => sendPushToUser(userId, {
        title: 'Order placed',
        body: `Your SMM order for ${selectedService.name || service} is in progress.`,
        url: '/orders',
        tag: `smm-${order.order}`,
      }),
      () => sendWebhook(userId, 'smm.order_placed', {
        orderId: order.order,
        service: selectedService.name || service,
        quantity: qty,
        link,
        cost,
      })
    );

    return NextResponse.json({
      success: true,
      orderId: order.order,
      // The Transaction's own Mongo id - needed by an external caller to
      // later check status (/api/smm/status) or request a refill
      // (/api/smm/refill), both of which key off THIS id, not the raw
      // provider order id above. Without it, an external integration
      // (e.g. a reseller's own site placing orders through this API)
      // could place an order but never look it up again.
      transactionId: txnId,
      newBalance: debited.walletBalance
    });
  } catch (error: any) {
    console.error('SMM order error:', error.message || error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
