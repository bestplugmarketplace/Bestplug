import { NextResponse } from 'next/server';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { inferHstoraCategory } from '@/lib/hstora';
import { getVisibleProducts as getHstoraProducts } from '@/lib/logVisibility';
import { cleanProviderName } from '@/lib/providerText';
import { getV2Products, V2_SECTION } from '@/lib/sammyLogs';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import dbConnect from '@/lib/mongodb';
import HstoraPriceOverride from '@/models/HstoraPriceOverride';
import PanelItemPrice from '@/models/PanelItemPrice';

// buyacc2 (HStora) lives on its own page/API now, separate from buyacc1
// (AccsZone) on /accounts - same split as Virtual Numbers, SMM, and My
// Catalog each having their own page, instead of merging two different
// providers behind one "Buy Accounts" listing.
export async function GET(request: Request) {
  const userId = await getUserId(request);
  const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'logs');
  const markups = await getMarkups();

  if (!process.env.HSTORA_API_KEY || !process.env.HSTORA_API_SECRET) {
    return NextResponse.json(
      { success: false, error: 'HStora API key not configured', products: [] },
      { status: 500 }
    );
  }

  try {
    const [listings] = await Promise.all([getHstoraProducts(), dbConnect()]);
    // Fetched once for the whole list rather than one query per product -
    // a manually-assigned per-item price is expected to be the rare
    // exception, not the common case, so this stays cheap even with a
    // large catalog.
    const overrides = await HstoraPriceOverride.find({}).select('hstoraProductId customBasePrice').lean();
    const overrideMap = new Map(overrides.map((o: any) => [o.hstoraProductId, o.customBasePrice]));

    let panelPriceMap = new Map<string, number>();
    if (panelOwnerId) {
      const panelPrices = await PanelItemPrice.find({ panelOwnerId, itemType: 'hstora' })
        .select('itemId finalPrice')
        .lean();
      panelPriceMap = new Map(panelPrices.map((p: any) => [p.itemId, p.finalPrice]));
    }

    const products = listings.map((listing) => {
      const category = inferHstoraCategory(listing.name, listing as unknown as Record<string, any>);

      // A panel owner's own final price for this product takes priority
      // over everything else - used exactly as they set it, no admin
      // markup and no panel markup stacked on top, per their explicit
      // request.
      const panelFinalPrice = panelPriceMap.get(String(listing.id));
      if (panelFinalPrice !== undefined) {
        return {
          id: `buyacc2_${listing.id}`,
          name: cleanProviderName(listing.name, 'Product'),
          category,
          mainCategory: category,
          price: panelFinalPrice,
          stock: typeof listing.stock_available === 'number' ? listing.stock_available : null,
          video: null,
          source: 'buyacc2',
        };
      }

      const override = overrideMap.get(String(listing.id));
      // HStora's real, current base price - computed regardless of whether
      // an override exists, since it's now also the floor an override can
      // never go below.
      const realCurrentPrice =
        listing.currency && listing.currency.toUpperCase() !== 'USD'
          ? (listing.price || 0)
          : toNgn(listing.price || 0);
      // An override replaces the BASE price, but can never go BELOW
      // HStora's real current price - if their wholesale price rises above
      // a stale override, the real (higher) price wins automatically, so
      // selling below cost is mathematically impossible no matter how long
      // it's been since the override was last checked. Your admin markup
      // and any panel markup still apply on top either way, same as a
      // regular listing, rather than the override being the exact final
      // customer price.
      const basePrice = override !== undefined ? Math.max(override, realCurrentPrice) : realCurrentPrice;
      return {
        id: `buyacc2_${listing.id}`,
        name: cleanProviderName(listing.name, 'Product'),
        category,
        mainCategory: category,
        // Trust HStora's own `currency` field rather than assuming USD - a
        // hardcoded USD assumption is exactly what caused the BenOTP numbers
        // pricing bug (overcharging ~1550x when that provider's prices
        // turned out to already be NGN).
        price: applyPanelMarkup(computeMarkup(basePrice, markups.accounts), panelPercent),
        stock: typeof listing.stock_available === 'number' ? listing.stock_available : null,
        video: null,
        source: 'buyacc2',
      };
    });

    // Logs V2: logs bought through the supplier account. If the supplier
    // is down, the HStora list above still loads.
    for (const p of await getV2Products().catch(() => [])) {
      (products as any[]).push({
        id: p.id,
        name: p.name,
        category: p.category,
        mainCategory: V2_SECTION,
        price: applyPanelMarkup(computeMarkup(p.price, markups.accounts), panelPercent),
        stock: p.stock,
        video: null,
        source: 'buyacc3',
      });
    }

    // Anonymous requests all get the same main-store prices, so let
    // Vercel's CDN serve them; signed-in requests may carry a child panel's
    // markup and are never shared.
    return NextResponse.json(
      { success: true, products, count: products.length },
      { headers: { 'Cache-Control': userId ? 'private, no-store' : 'public, s-maxage=60, stale-while-revalidate=600' } },
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'HStora network error', products: [] },
      { status: 500 }
    );
  }
}
