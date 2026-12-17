import { maybeCheckProviderBalances } from '@/lib/providerBalances';
import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import { getNumber, cancelNumber, poolLabel, getServices, getAll1Price, getAll2Price, BenotpPool } from '@/lib/benotp';
import { getBenotpPrices, getMarkups, computeMarkup } from '@/lib/pricing';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { panelCanSell, settlePanelSale } from '@/lib/panelSettlement';
import { cooldownResponse, handleProviderFailure } from '@/lib/providerCooldown';
import { creditReferralCommission } from '@/lib/referralCommission';
import { sendWebhook } from '@/lib/sendWebhook';

const VALID_POOLS: BenotpPool[] = ['usa1', 'usa2', 'all1', 'all2'];

// All four pools now have a live per-service pricing path (see
// lib/benotp.ts) - the numbers page shows a real price for each specific
// service before purchase, so this route must charge that same price, not
// a flat per-pool number. Charging flat here while the UI quotes live
// per-service prices was a real bug: two customers picking different-priced
// services from the same pool would see different quotes but pay the
// identical flat amount. The flat admin-set price is now only a fallback
// for when a live lookup fails (see priceNgn === null below).
async function resolveLivePriceNgn(
  pool: BenotpPool,
  service: string,
  country: string | undefined,
  areaCode: string | undefined,
  poolId: string | undefined
): Promise<number | null> {
  const markups = await getMarkups();

  if (pool === 'usa1' || pool === 'usa2') {
    const services = await getServices(pool);
    const match = services.find((s) => s.service === service);
    if (!match) return null;
    if (match.available === false) return null;
    // BenOTP's price is already NGN, not USD - see note in lib/benotp.ts /
    // the services route. Do not wrap in toNgn() here either, or a
    // customer gets charged ~1550x the quoted price.
    return computeMarkup(match.price, markups.numbers);
  }

  if (pool === 'all1' || pool === 'all2') {
    if (!country) return null;
    const quote = pool === 'all1'
      ? await getAll1Price(service, country, areaCode, poolId)
      : await getAll2Price(service, country, areaCode);
    if (!quote || quote.price <= 0 || quote.count <= 0) return null;
    return computeMarkup(quote.price, markups.numbers);
  }

  return null;
}

export async function POST(request: Request) {
  await dbConnect();

  const userId = await getUserId(request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { pool, service, country, areaCode, carrier, poolId } = await request.json();
  if (!pool || !VALID_POOLS.includes(pool) || !service) {
    return NextResponse.json({ error: 'Pool and service are required' }, { status: 400 });
  }
  if ((pool === 'all1' || pool === 'all2') && !country) {
    return NextResponse.json({ error: 'Country is required for this pool' }, { status: 400 });
  }

  const user = await User.findById(userId);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }
  if (user.suspended) {
    return NextResponse.json({ error: 'Your account is suspended. Contact support.' }, { status: 403 });
  }

  try {
    let priceNgn: number | null = null;
    try {
      priceNgn = await resolveLivePriceNgn(pool, service, country, areaCode, poolId);
    } catch (priceError: any) {
      console.error(`BenOTP live price lookup failed (${pool}/${service}):`, priceError?.message || priceError);
      priceNgn = null;
    }

    // Live lookup failed or service not found - fall back to the flat
    // admin-set price rather than blocking the purchase outright.
    if (priceNgn === null) {
      const flatPrices = await getBenotpPrices();
      priceNgn = flatPrices[pool];
    }

    if (!priceNgn || priceNgn <= 0) {
      return NextResponse.json({ error: 'Pricing not available for this service right now' }, { status: 400 });
    }

    // A panel customer pays a SECOND markup layer on top of our own -
    // applied here after either the live-lookup or flat-fallback price
    // was resolved above, so both paths are covered uniformly.
    const storePriceNgn = priceNgn;
    const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'numbers');
    priceNgn = applyPanelMarkup(storePriceNgn, panelPercent);

    // Same atomic check-and-deduct pattern used for TigerSMS/AccsZone -
    // avoids the balance-race issue those were fixed for.
    const cooling = await cooldownResponse('numbers');
    if (cooling) return cooling;
    const panelGate = await panelCanSell(panelOwnerId, priceNgn);
    if (!panelGate.ok) return NextResponse.json({ success: false, error: panelGate.error }, { status: 400 });

    const debited = await User.findOneAndUpdate(
      { _id: userId, walletBalance: { $gte: priceNgn } },
      { $inc: { walletBalance: -priceNgn } },
      { returnDocument: 'after' }
    );

    if (!debited) {
      const currentBalance = parseFloat(String(user.walletBalance)) || 0;
      return NextResponse.json(
        { error: `Insufficient balance. Need ₦${priceNgn.toFixed(2)}, Have ₦${currentBalance.toFixed(2)}` },
        { status: 400 }
      );
    }

    let order;
    try {
      order = await getNumber(pool, { service, country, areaCode, carrier, poolId });
    } catch (buyError: any) {
      await User.findByIdAndUpdate(userId, { $inc: { walletBalance: priceNgn } });
      const coolResp = await handleProviderFailure('numbers', buyError);
      if (coolResp) return coolResp;
      console.error('BenOTP purchase failed:', buyError?.message || buyError);
      return NextResponse.json(
        { error: 'Could not get a number from this pool right now - your wallet has been refunded.' },
        { status: 400 }
      );
    }

    try {
      const txn = await Transaction.create({
        userId,
        type: 'virtual_number',
        description: `Virtual number (${poolLabel(pool)}): ${order.phoneNumber} (${service})`,
        amount: priceNgn,
        status: 'success',
        activationId: order.activationId,
        metadata: { provider: 'benotp', pool, phoneNumber: order.phoneNumber, service },
      });

      await creditReferralCommission({
        buyerId: userId,
        purchaseAmount: priceNgn,
        buyerTransactionId: String(txn._id),
        description: `Virtual number: ${service}`,
      });
    } catch (txError: any) {
      console.error('Failed to record transaction after successful BenOTP purchase:', txError);
      await User.findByIdAndUpdate(userId, { $inc: { walletBalance: priceNgn } });
      try {
        await cancelNumber(pool, order.activationId);
      } catch (cancelError) {
        console.error('Failed to cancel BenOTP activation during rollback:', cancelError);
      }
      return NextResponse.json({ error: 'Could not complete purchase, please try again' }, { status: 500 });
    }

    await settlePanelSale({ panelOwnerId, customerPrice: priceNgn, ourPrice: storePriceNgn, description: `virtual number (${poolLabel(pool)})`, reference: `benotp-${order.activationId}` });

    runAfterResponse(() => maybeCheckProviderBalances());
    runAfterResponse(() => sendWebhook(userId, 'number.purchased', {
      orderId: order.activationId,
      phoneNumber: order.phoneNumber,
      service,
      pool,
      price: priceNgn,
    }));

    return NextResponse.json({
      success: true,
      orderId: order.activationId,
      phoneNumber: order.phoneNumber,
      pool,
      price: priceNgn,
      newBalance: debited.walletBalance,
    });
  } catch (e: any) {
    console.error('BenOTP buy number error:', e);
    console.error('Upstream provider error:', e.message || e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
