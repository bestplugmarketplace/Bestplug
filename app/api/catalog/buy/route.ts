import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';
import CatalogProduct from '@/models/CatalogProduct';
import CatalogItem from '@/models/CatalogItem';
import Transaction from '@/models/Transaction';
import { sendSellerOrderPlacedEmail } from '@/lib/email';
import { sendWebhook } from '@/lib/sendWebhook';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { panelCanSell, settlePanelSale } from '@/lib/panelSettlement';
import PanelItemPrice from '@/models/PanelItemPrice';
import { creditReferralCommission } from '@/lib/referralCommission';

// Digital goods: 24h hold, matches "delivered instantly, buyer can
// inspect right away" - see lib/releaseEarnings.ts.
const DIGITAL_HOLD_HOURS = 24;
// Physical goods: a much longer fallback (shipping takes real time, and
// the PRIMARY release trigger is the buyer explicitly confirming receipt
// via /api/marketplace/orders/[transactionId]/confirm-receipt, not this
// timer) - this is only a safety net so a seller's funds can't be held
// forever if a buyer simply never confirms and never disputes either.
const PHYSICAL_FALLBACK_HOLD_DAYS = 14;

export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const { productId, shippingAddress, itemId } = await request.json();
  if (!productId) return NextResponse.json({ success: false, error: 'productId is required' }, { status: 400 });

  const user = await User.findById(userId);
  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
  if (user.suspended) {
    return NextResponse.json({ success: false, error: 'Your account is suspended. Contact support.' }, { status: 403 });
  }

  const product = await CatalogProduct.findById(productId);
  if (!product || !product.active) {
    return NextResponse.json({ success: false, error: 'Product not found or unavailable' }, { status: 404 });
  }
  // Defense in depth - /api/marketplace/products already filters these
  // out of the public listing, but a direct API call with a known
  // productId must be blocked too, not just hidden from browsing.
  if (product.sellerId && product.approvalStatus !== 'approved') {
    return NextResponse.json({ success: false, error: 'This listing is awaiting admin review and is not yet available.' }, { status: 403 });
  }

  const isPhysical = product.productType === 'physical';

  // Marketplace listings could carry a different panel markup rate than
  // your own catalog, but no new product can ever have a sellerId again
  // now that Marketplace is gone - always 'catalog' going forward.
  const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'catalog');

  if (isPhysical) {
    const { fullName, phone, address, city, state } = shippingAddress || {};
    if (!fullName?.trim() || !phone?.trim() || !address?.trim() || !city?.trim() || !state?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Full shipping address (name, phone, address, city, state) is required for physical items' },
        { status: 400 }
      );
    }
  }

  // Digital: lock one specific CatalogItem row (existing behavior,
  // unchanged). Physical: atomically decrement the quantity count
  // instead - same $gte-guarded pattern as every wallet debit in this
  // app, just applied to a stock number instead of money.
  let item: any = null;
  if (isPhysical) {
    const decremented = await CatalogProduct.findOneAndUpdate(
      { _id: productId, physicalStock: { $gte: 1 } },
      { $inc: { physicalStock: -1 } },
      { returnDocument: 'after' }
    );
    if (!decremented) {
      return NextResponse.json({ success: false, error: 'This product is out of stock' }, { status: 400 });
    }
  } else {
    // A specific unit was requested (customer picked one after viewing
    // its preview) - claim exactly that one if it's still available.
    // Falls through to "any available unit" below if it's gone (someone
    // else bought it in the meantime) or the id was invalid, rather than
    // failing outright - the customer picked based on a preview, not a
    // guaranteed reservation, so losing a race just means a different
    // unit gets assigned instead of the purchase failing entirely.
    if (itemId) {
      item = await CatalogItem.findOneAndUpdate(
        { _id: itemId, productId, status: 'available' },
        { $set: { status: 'sold', soldTo: userId, soldAt: new Date() } },
        { returnDocument: 'after' }
      );
    }
    if (!item) {
      item = await CatalogItem.findOneAndUpdate(
        { productId, status: 'available' },
        { $set: { status: 'sold', soldTo: userId, soldAt: new Date() } },
        { returnDocument: 'after' }
      );
    }
    if (!item) {
      return NextResponse.json({ success: false, error: 'This product is out of stock' }, { status: 400 });
    }
  }

  // Computed AFTER the unit is claimed (not before) specifically so a
  // per-unit customPrice override can be used - a specific higher-value
  // unit genuinely costs more than its siblings in the same listing.
  // Physical products have no CatalogItem/customPrice concept, so they
  // always use the product's own price.
  const basePrice = isPhysical ? product.price : (item?.customPrice ?? product.price);

  // A panel owner's own final price for this specific unit takes
  // priority over everything else - used exactly as they set it, no
  // markup stacked on top, per their explicit request. Only checked for
  // digital items (isPhysical has no CatalogItem/item to key this on).
  let finalPrice: number;
  if (!isPhysical && item && panelOwnerId) {
    const panelPrice = await PanelItemPrice.findOne({
      panelOwnerId,
      itemType: 'catalog',
      itemId: String(item._id),
    })
      .select('finalPrice')
      .lean();
    finalPrice = (panelPrice as any)?.finalPrice ?? applyPanelMarkup(basePrice, panelPercent);
  } else {
    finalPrice = applyPanelMarkup(basePrice, panelPercent);
  }

  // Stock is already reserved above, so a refused panel order must go
  // through the same rollback as insufficient funds.
  const panelGate = await panelCanSell(panelOwnerId, finalPrice);
  const debited = panelGate.ok
    ? await User.findOneAndUpdate(
        { _id: userId, walletBalance: { $gte: finalPrice } },
        { $inc: { walletBalance: -finalPrice } },
        { returnDocument: 'after' }
      )
    : null;

  if (!debited) {
    // Roll back whichever stock decrement happened above.
    if (isPhysical) {
      await CatalogProduct.findByIdAndUpdate(productId, { $inc: { physicalStock: 1 } });
    } else {
      await CatalogItem.findByIdAndUpdate(item._id, {
        $set: { status: 'available' },
        $unset: { soldTo: '', soldAt: '' },
      });
    }
    return NextResponse.json({ success: false, error: panelGate.ok ? 'Insufficient funds' : panelGate.error }, { status: 400 });
  }

  let accountData: Record<string, string> | undefined;
  if (!isPhysical) {
    // Admin enters credentials as freeform text and often puts multiple
    // fields on separate lines (email, password, recovery, etc.) - split
    // those into individually labeled entries instead of one merged blob,
    // so the Orders page shows each line with its own copy button.
    const credentialLines = item.credentials
      .split('\n')
      .map((line: string) => line.trim())
      .filter((line: string) => line.length > 0);
    accountData =
      credentialLines.length <= 1
        ? { Details: item.credentials }
        : Object.fromEntries(credentialLines.map((line: string, i: number) => [`Line ${i + 1}`, line]));
  }

  const txn = await Transaction.create({
    userId,
    type: 'account_purchase',
    description: isPhysical ? `Bought ${product.name} (shipping)` : `Bought ${product.name}`,
    amount: finalPrice,
    status: 'success',
    metadata: {
      source: 'catalog',
      productId: String(product._id),
      productName: product.name,
      category: product.category,
      productType: product.productType,
      accountData,
      instructions: product.instructions || null,
      shippingAddress: isPhysical ? shippingAddress : undefined,
      deliveryConfirmed: isPhysical ? false : undefined,
    },
  });

  await creditReferralCommission({
    buyerId: userId,
    purchaseAmount: finalPrice,
    buyerTransactionId: String(txn._id),
    description: `Bought ${product.name}`,
  });

  // Marketplace revenue split - only runs when this listing belongs to a
  // seller (your own admin-stocked catalog has no sellerId, so this is a
  // no-op for every purchase that isn't a marketplace sale). Commission
  // is checked against the seller's CURRENT verified status at the exact
  // moment of this sale, not cached from when they listed the item - so
  // a lapsed verification correctly reverts to the higher rate on the
  // very next sale, per your requirement. This never blocks or fails the
  // buyer's purchase above, which has already fully succeeded by this
  // point - a failure here only means the seller's earning didn't post,
  // logged for manual follow-up rather than undoing a completed sale.
  //
  // Anti-scam hold: the seller's cut is NOT credited to their wallet yet.
  // Digital: held 24h, released automatically if no dispute (buyer had a
  // full day to inspect something delivered instantly). Physical: held
  // until the buyer explicitly confirms receipt (see
  // /api/marketplace/orders/[transactionId]/confirm-receipt), with a
  // 14-day fallback release so funds can't be stuck forever if a buyer
  // just never clicks confirm and never disputes either.
  if (product.sellerId) {
    try {
      const holdMs = isPhysical
        ? PHYSICAL_FALLBACK_HOLD_DAYS * 24 * 60 * 60 * 1000
        : DIGITAL_HOLD_HOURS * 60 * 60 * 1000;
      const releaseAt = new Date(Date.now() + holdMs);
      const seller = await User.findById(product.sellerId).select('seller email');
      const isSellerVerified =
        !!seller?.seller?.verified &&
        !!seller.seller.verifiedUntil &&
        new Date(seller.seller.verifiedUntil) > new Date();
      const commissionRate = isSellerVerified ? 0.10 : 0.25;
      const sellerEarning = Math.round(product.price * (1 - commissionRate));

      await Transaction.create({
        userId: product.sellerId,
        type: 'seller_earning',
        description: isPhysical
          ? `Sale: ${product.name} (${Math.round((1 - commissionRate) * 100)}% of ₦${product.price.toLocaleString()}) - held until buyer confirms receipt`
          : `Sale: ${product.name} (${Math.round((1 - commissionRate) * 100)}% of ₦${product.price.toLocaleString()}) - held ${DIGITAL_HOLD_HOURS}h`,
        amount: sellerEarning,
        status: 'pending',
        reference: `seller-earning-${txn._id}`,
        metadata: {
          productId: String(product._id),
          buyerTransactionId: String(txn._id),
          buyerId: String(userId),
          commissionRate,
          releaseAt: releaseAt.toISOString(),
          requiresBuyerConfirmation: isPhysical,
        },
      });

      if (seller?.email) {
        runAfterResponse(() => sendSellerOrderPlacedEmail({
          to: seller.email,
          productName: product.name,
          amount: sellerEarning,
          isPhysical,
        }));
      }
    } catch (sellerErr: any) {
      console.error('Seller earning record failed (purchase itself succeeded):', sellerErr.message);
    }
  }

  // Panel owner's earning is purely the markup THEY set, entirely
  // separate from the seller/platform commission split above - a
  // failure here only means the panel owner's earning didn't post,
  // never something that should undo or fail the buyer's completed
  // purchase.
  await settlePanelSale({ panelOwnerId, customerPrice: finalPrice, ourPrice: basePrice, description: product.name, reference: `catalog-${txn._id}` });

  runAfterResponse(() => sendWebhook(userId, 'account.purchased', {
    orderId: String(txn._id),
    productName: product.name,
    amount: finalPrice,
  }));

  return NextResponse.json({
    success: true,
    message: isPhysical ? 'Order placed! The seller will ship your item.' : 'Purchase successful!',
    credentials: isPhysical ? null : item.credentials,
    newBalance: debited.walletBalance,
    orderId: String(txn._id),
  });
}
