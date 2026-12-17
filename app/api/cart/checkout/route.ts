import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import { postReceipt, naira } from '@/lib/receipts';
import { getAllListings as getAccszoneListings, purchaseListing as purchaseAccszoneListing } from '@/lib/accszone';
import { createOrder as createHstoraOrder } from '@/lib/hstora';
import { getVisibleProducts as getHstoraProducts } from '@/lib/logVisibility';
import { boostproviderRequest } from '@/lib/boostprovider';
import { SMM_AVAILABLE, SMM_UNAVAILABLE_MESSAGE } from '@/lib/smmAvailability';
import { getUserId } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import Cart from '@/models/Cart';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { panelCanSell, settlePanelSale } from '@/lib/panelSettlement';
import { handleProviderFailure, cooldownMessage } from '@/lib/providerCooldown';
import { getLifetimeSpend, getTierForSpend } from '@/lib/loyalty';
import { creditReferralCommission } from '@/lib/referralCommission';
import crypto from 'crypto';

type CheckoutResult = { productId: string; name: string; success: boolean; error?: string };

export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const user = await User.findById(userId);
  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
  if (user.suspended) {
    return NextResponse.json({ success: false, error: 'Your account is suspended. Contact support.' }, { status: 403 });
  }

  // Coupon (if any) is applied at the very end as a wallet credit once we
  // know how much was actually spent - see the bottom of this function.
  let couponCode: string | undefined;
  try {
    const body = await request.clone().json();
    couponCode = body?.couponCode ? String(body.couponCode).trim() : undefined;
  } catch {}
  const startingBalance = user.walletBalance;

  const cart = await Cart.findOne({ userId });
  if (!cart || cart.items.length === 0) {
    return NextResponse.json({ success: false, error: 'Your cart is empty' }, { status: 400 });
  }

  const accountItems = cart.items.filter((i) => i.type !== 'smm');
  const smmItems = cart.items.filter((i) => i.type === 'smm');

  const markups = await getMarkups();
  const results: CheckoutResult[] = [];
  const remainingItems: typeof cart.items = [];

  // Fetched once for the whole checkout, not per item - same buyer, same
  // panel, for every item in this one cart. Accumulated across all 3
  // item-type blocks below and credited in a single Transaction at the
  // end, rather than one per line item, to keep this already-complex
  // multi-provider checkout function simpler to reason about.
  const { percent: accountsPanelPercent, panelOwnerId } = await getPanelMarkup(userId, 'accounts');
  const { percent: smmPanelPercent } = await getPanelMarkup(userId, 'smm');
  let panelEarningTotal = 0;
  // Customer total and our total for panel items, so an own-gateway panel
  // can be charged our price (and each item is checked against what's left).
  let panelSaleTotal = 0;
  let panelOurTotal = 0;

  if (accountItems.length > 0) {
    const accszoneItems = accountItems.filter((i) => String(i.productId).startsWith('buyacc1_'));
    const hstoraItems = accountItems.filter((i) => String(i.productId).startsWith('buyacc2_'));
    const unknownItems = accountItems.filter(
      (i) => !String(i.productId).startsWith('buyacc1_') && !String(i.productId).startsWith('buyacc2_')
    );

    for (const item of unknownItems) {
      results.push({ productId: item.productId, name: item.name, success: false, error: 'Unknown product source' });
      remainingItems.push(item);
    }

    if (accszoneItems.length > 0) {
      let liveListings: any[] = [];
      try {
        liveListings = await getAccszoneListings();
      } catch {}

      for (const item of accszoneItems) {
        const rawId = String(item.productId).replace(/^buyacc1_/, '');
        const liveListing = liveListings.find((l: any) => String(l.id) === String(rawId));

        if (!liveListing) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'No longer available' });
          remainingItems.push(item);
          continue;
        }

        if (typeof liveListing.available_stock === 'number' && item.quantity > liveListing.available_stock) {
          results.push({
            productId: item.productId,
            name: item.name,
            success: false,
            error: `Only ${liveListing.available_stock} available`,
          });
          remainingItems.push(item);
          continue;
        }

        const baseUnitPriceUsd = parseFloat(String(liveListing.price));
        if (isNaN(baseUnitPriceUsd) || baseUnitPriceUsd <= 0) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'Invalid product price' });
          remainingItems.push(item);
          continue;
        }

        const storeUnitPrice = computeMarkup(toNgn(baseUnitPriceUsd), markups.accounts);
        const unitPrice = applyPanelMarkup(storeUnitPrice, accountsPanelPercent);
        const cost = unitPrice * item.quantity;

        if (!(await panelCanSell(panelOwnerId, panelOurTotal + cost)).ok) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'This store is temporarily unable to take orders' });
          remainingItems.push(item);
          continue;
        }

        const debited = await User.findOneAndUpdate(
          { _id: userId, walletBalance: { $gte: cost } },
          { $inc: { walletBalance: -cost } },
          { returnDocument: 'after' }
        );

        if (!debited) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'Insufficient funds' });
          remainingItems.push(item);
          continue;
        }

        let purchaseResult;
        try {
          purchaseResult = await purchaseAccszoneListing(rawId, item.quantity);
        } catch {
          await User.findByIdAndUpdate(userId, { $inc: { walletBalance: cost } });
          results.push({ productId: item.productId, name: item.name, success: false, error: 'Purchase failed, refunded' });
          remainingItems.push(item);
          continue;
        }

        try {
          const txn = await Transaction.create({
            userId,
            type: 'account_purchase',
            description: `Bought ${item.quantity} x ${item.name}`,
            amount: cost,
            status: 'success',
            metadata: {
              productId: item.productId,
              source: 'buyacc1',
              productName: item.name,
              category: item.category || null,
              quantity: item.quantity,
              // One entry per account, not a single joined blob - see
              // matching note in api/accounts/buy/route.ts.
              accountData:
                purchaseResult.accounts.length === 1
                  ? { Account: purchaseResult.accounts[0] }
                  : Object.fromEntries(purchaseResult.accounts.map((acc, i) => [`Account ${i + 1}`, acc])),
            },
          });

          await creditReferralCommission({
            buyerId: userId,
            purchaseAmount: cost,
            buyerTransactionId: String(txn._id),
            description: `Bought ${item.quantity} x ${item.name}`,
          });
        } catch (txError) {
          console.error('Failed to record account Transaction after successful purchase:', txError);
        }

        results.push({ productId: item.productId, name: item.name, success: true });
        panelEarningTotal += (unitPrice - storeUnitPrice) * item.quantity;
        panelSaleTotal += unitPrice * item.quantity;
        panelOurTotal += storeUnitPrice * item.quantity;
      }
    }

    if (hstoraItems.length > 0) {
      let liveProducts: any[] = [];
      try {
        liveProducts = await getHstoraProducts();
      } catch {}

      for (const item of hstoraItems) {
        const rawId = String(item.productId).replace(/^buyacc2_/, '');
        const liveProduct = liveProducts.find((p: any) => String(p.id) === String(rawId));

        if (!liveProduct) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'No longer available' });
          remainingItems.push(item);
          continue;
        }

        if (typeof liveProduct.stock_available === 'number' && item.quantity > liveProduct.stock_available) {
          results.push({
            productId: item.productId,
            name: item.name,
            success: false,
            error: `Only ${liveProduct.stock_available} available`,
          });
          remainingItems.push(item);
          continue;
        }

        const baseUnitPrice = liveProduct.price;
        if (isNaN(baseUnitPrice) || baseUnitPrice <= 0) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'Invalid product price' });
          remainingItems.push(item);
          continue;
        }

        // Trust HStora's own `currency` field rather than assuming USD -
        // see the matching fix in /api/logs/products.
        const baseUnitPriceNgn =
          liveProduct.currency && String(liveProduct.currency).toUpperCase() !== 'USD'
            ? baseUnitPrice
            : toNgn(baseUnitPrice);
        const storeUnitPrice = computeMarkup(baseUnitPriceNgn, markups.accounts);
        const unitPrice = applyPanelMarkup(storeUnitPrice, accountsPanelPercent);
        const cost = unitPrice * item.quantity;

        if (!(await panelCanSell(panelOwnerId, panelOurTotal + cost)).ok) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'This store is temporarily unable to take orders' });
          remainingItems.push(item);
          continue;
        }

        const debited = await User.findOneAndUpdate(
          { _id: userId, walletBalance: { $gte: cost } },
          { $inc: { walletBalance: -cost } },
          { returnDocument: 'after' }
        );

        if (!debited) {
          results.push({ productId: item.productId, name: item.name, success: false, error: 'Insufficient funds' });
          remainingItems.push(item);
          continue;
        }

        let purchaseResult;
        try {
          const externalOrderId = `bestplug-${userId}-${crypto.randomUUID()}`;
          purchaseResult = await createHstoraOrder(rawId, item.quantity, externalOrderId);
        } catch (hstoraErr: any) {
          const cooling = await handleProviderFailure('logs', hstoraErr);
          await User.findByIdAndUpdate(userId, { $inc: { walletBalance: cost } });
          results.push({ productId: item.productId, name: item.name, success: false, error: cooling ? cooldownMessage(10, true) : 'Purchase failed, refunded' });
          remainingItems.push(item);
          continue;
        }

        try {
          const deliveredItems = purchaseResult.delivery?.items || [];
          const txn = await Transaction.create({
            userId,
            type: 'account_purchase',
            description: `Bought ${item.quantity} x ${item.name}`,
            amount: cost,
            status: 'success',
            metadata: {
              productId: item.productId,
              source: 'buyacc2',
              productName: item.name,
              category: item.category || null,
              quantity: item.quantity,
              accountData:
                deliveredItems.length === 1
                  ? { Account: deliveredItems[0] }
                  : Object.fromEntries(deliveredItems.map((acc: string, i: number) => [`Account ${i + 1}`, acc])),
            },
          });

          await creditReferralCommission({
            buyerId: userId,
            purchaseAmount: cost,
            buyerTransactionId: String(txn._id),
            description: `Bought ${item.quantity} x ${item.name}`,
          });
        } catch (txError) {
          console.error('Failed to record account Transaction after successful purchase:', txError);
        }

        results.push({ productId: item.productId, name: item.name, success: true });
        panelEarningTotal += (unitPrice - storeUnitPrice) * item.quantity;
        panelSaleTotal += unitPrice * item.quantity;
        panelOurTotal += storeUnitPrice * item.quantity;
      }
    }
  }

  if (smmItems.length > 0) {
    let liveServices: any[] = [];
    if (SMM_AVAILABLE) {
      try {
        const smmData = await boostproviderRequest('services');
        liveServices = Array.isArray(smmData) ? smmData : [];
      } catch {}
    }

    for (const item of smmItems) {
      const liveService = liveServices.find((s: any) => String(s.service) === String(item.productId));

      if (!liveService) {
        results.push({
          productId: item.productId,
          name: item.name,
          success: false,
          error: SMM_AVAILABLE ? 'Service no longer available' : SMM_UNAVAILABLE_MESSAGE,
        });
        remainingItems.push(item);
        continue;
      }

      const baseCostUsd = (parseFloat(liveService.rate) * item.quantity) / 1000;
      if (isNaN(baseCostUsd) || baseCostUsd <= 0) {
        results.push({ productId: item.productId, name: item.name, success: false, error: 'Invalid price' });
        remainingItems.push(item);
        continue;
      }
      const storeCost = computeMarkup(toNgn(baseCostUsd), markups.smm);
      const markedCost = applyPanelMarkup(storeCost, smmPanelPercent);
      // Same upfront price reduction as /api/smm/order - the customer
      // sees and pays the discounted amount directly, matching what
      // /api/smm/services already showed them.
      const smmDiscountPercent = user.personalDiscountPercent || 0;
      const cost = smmDiscountPercent > 0 ? Math.round(markedCost * (1 - smmDiscountPercent / 100) * 100) / 100 : markedCost;

      if (!(await panelCanSell(panelOwnerId, panelOurTotal + cost)).ok) {
        results.push({ productId: item.productId, name: item.name, success: false, error: 'This store is temporarily unable to take orders' });
        remainingItems.push(item);
        continue;
      }

      const debited = await User.findOneAndUpdate(
        { _id: userId, walletBalance: { $gte: cost } },
        { $inc: { walletBalance: -cost } },
        { returnDocument: 'after' }
      );

      if (!debited) {
        results.push({ productId: item.productId, name: item.name, success: false, error: 'Insufficient funds' });
        remainingItems.push(item);
        continue;
      }

      let order;
      try {
        order = await boostproviderRequest('add', {
          service: item.productId,
          link: item.link,
          quantity: item.quantity.toString(),
        });
      } catch (providerError: any) {
        const coolingSmm = await handleProviderFailure('smm', providerError);
        await User.findByIdAndUpdate(userId, { $inc: { walletBalance: cost } });
        results.push({ productId: item.productId, name: item.name, success: false, error: coolingSmm ? cooldownMessage(10, true) : 'Order failed, refunded' });
        remainingItems.push(item);
        continue;
      }

      try {
        const txn = await Transaction.create({
          userId,
          type: 'smm',
          description: `SMM order: ${item.name} x${item.quantity}`,
          amount: cost,
          status: 'success',
          activationId: String(order.order),
          metadata: { serviceName: item.name, quantity: item.quantity },
        });

        await creditReferralCommission({
          buyerId: userId,
          purchaseAmount: cost,
          buyerTransactionId: String(txn._id),
          description: `SMM order: ${item.name}`,
        });
      } catch (txError) {
        console.error('Failed to record SMM Transaction after successful order:', txError);
      }

      results.push({ productId: item.productId, name: item.name, success: true });
      panelEarningTotal += cost - storeCost;
      panelSaleTotal += cost;
      panelOurTotal += storeCost;
    }
  }

  cart.items = remainingItems;
  await cart.save();

  // Credited once for the whole checkout rather than per item - keeps
  // this already-complex multi-provider function simpler, and matches
  // how every panel_earning Transaction elsewhere in the app represents
  // one sale event, just scoped here to "one checkout" instead of "one
  // item" since a cart can mix multiple items in a single payment.
  if (panelOwnerId && panelSaleTotal > 0) {
    await settlePanelSale({
      panelOwnerId,
      customerPrice: panelSaleTotal,
      ourPrice: panelOurTotal,
      description: `cart checkout (${results.filter((r) => r.success).length} item(s))`,
      reference: `cart-${userId}-${Date.now()}`,
    });
  }

  let finalUser = await User.findById(userId);
  const allSucceeded = results.every((r) => r.success);
  const anySucceeded = results.some((r) => r.success);

  // Captured ONCE, right after the purchase loop and before either
  // discount below runs - this is the pure gross amount spent on
  // PRODUCTS this checkout, unaffected by the coupon/tier credits that
  // are about to be added back to the wallet. Both discounts are
  // computed off this same figure rather than each other, so using both
  // a coupon AND being a loyalty tier doesn't compound multiplicatively
  // in a confusing way - each is a flat percentage of the same base.
  const grossSpentThisCheckout = finalUser ? startingBalance - finalUser.walletBalance : 0;

  let couponApplied: { code: string; discountAmount: number } | null = null;
  if (couponCode && anySucceeded && finalUser && grossSpentThisCheckout > 0) {
    const totalSpent = grossSpentThisCheckout;
    if (totalSpent > 0) {
      const { validateCoupon, markCouponRedeemed } = await import('@/lib/coupon');
      const validation = await validateCoupon(couponCode, userId, totalSpent);
      if (validation.valid && validation.coupon && validation.discountAmount) {
        // Claim the redemption FIRST, atomically. If someone else grabbed
        // the last available use in the moment between our check above
        // and now, this returns false and we simply don't grant the
        // discount - rather than crediting it and THEN discovering the
        // limit was already exceeded.
        const redeemed = await markCouponRedeemed(validation.coupon._id);
        if (redeemed) {
          finalUser = await User.findByIdAndUpdate(
            userId,
            { $inc: { walletBalance: validation.discountAmount } },
            { returnDocument: 'after' }
          );
          // Wrapped separately: the wallet credit above already succeeded,
          // so a failure recording this Transaction (e.g. a future enum
          // mismatch, same class of bug this line just got added to fix)
          // must never crash the whole checkout response after the
          // customer's purchase and discount already went through fine.
          try {
            await Transaction.create({
              userId,
              type: 'coupon_discount',
              description: `Coupon ${validation.coupon.code} applied`,
              amount: validation.discountAmount,
              status: 'success',
              metadata: { couponCode: validation.coupon.code },
            });
          } catch (txError: any) {
            console.error('Failed to record coupon_discount Transaction:', txError.message);
          }
          couponApplied = { code: validation.coupon.code, discountAmount: validation.discountAmount };
        }
      }
    }
  }

  // Automatic loyalty tier discount - no code needed, unlike coupons.
  // Based on LIFETIME spend (including this checkout's purchases, so a
  // purchase that crosses into a new tier gets that tier's discount
  // immediately rather than "next time"), applied as a flat percentage
  // of the same gross-spend figure the coupon discount used above - the
  // two stack additively, not multiplicatively.
  let tierApplied: { tierName: string; discountPercent: number; discountAmount: number } | null = null;
  if (anySucceeded && finalUser && grossSpentThisCheckout > 0) {
    try {
      const lifetimeSpend = await getLifetimeSpend(userId);
      const tier = getTierForSpend(lifetimeSpend);
      if (tier.discountPercent > 0) {
        const tierDiscountAmount = Math.round(grossSpentThisCheckout * (tier.discountPercent / 100));
        if (tierDiscountAmount > 0) {
          finalUser = await User.findByIdAndUpdate(
            userId,
            { $inc: { walletBalance: tierDiscountAmount } },
            { returnDocument: 'after' }
          );
          try {
            await Transaction.create({
              userId,
              type: 'tier_discount',
              description: `${tier.name} loyalty discount (${tier.discountPercent}%)`,
              amount: tierDiscountAmount,
              status: 'success',
              metadata: { tierName: tier.name, discountPercent: tier.discountPercent },
            });
          } catch (txError: any) {
            console.error('Failed to record tier_discount Transaction:', txError.message);
          }
          tierApplied = { tierName: tier.name, discountPercent: tier.discountPercent, discountAmount: tierDiscountAmount };
        }
      }
    } catch (tierError: any) {
      // Loyalty discount is a bonus on top of a purchase that already
      // succeeded - a failure computing it must never affect the
      // response for the purchase itself.
      console.error('Loyalty tier discount error:', tierError.message);
    }
  }

  const okItems = results.filter((r) => r.success);
  if (okItems.length) {
    runAfterResponse(() =>
      postReceipt(userId, 'Logs', `Your cart checkout was successful (${okItems.length} item${okItems.length === 1 ? '' : 's'}).`, [
        ['Items', okItems.map((r) => r.name).join(', ').slice(0, 300)],
      ], 'Your orders and account details are on your Orders page.'),
    );
  }

  return NextResponse.json({
    success: allSucceeded,
    partial: !allSucceeded && results.some((r) => r.success),
    results,
    newBalance: finalUser?.walletBalance ?? null,
    couponApplied,
    tierApplied,
  });
}
