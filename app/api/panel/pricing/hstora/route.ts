import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import PanelItemPrice from '@/models/PanelItemPrice';
import HstoraPriceOverride from '@/models/HstoraPriceOverride';
import { inferHstoraCategory } from '@/lib/hstora';
import { getVisibleProducts as getHstoraProducts } from '@/lib/logVisibility';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';

export const dynamic = 'force-dynamic';

// Lists a panel owner's own view of the live HStora catalog, each with
// the price their customers would pay by default (admin markup + their
// own panel markup) alongside any final price they've set themselves.
export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  await dbConnect();
  const user = await User.findById(userId).select('panelOwner');
  if (!user?.panelOwner || user.panelOwner.status !== 'approved') {
    return NextResponse.json({ success: false, error: 'Not an approved panel owner' }, { status: 403 });
  }

  const { percent: panelPercent } = await getPanelMarkup(userId, 'logs');
  const markups = await getMarkups();

  if (!process.env.HSTORA_API_KEY || !process.env.HSTORA_API_SECRET) {
    return NextResponse.json({ success: false, error: 'HStora API key not configured', items: [] }, { status: 500 });
  }

  try {
    const [listings, panelPrices, adminOverrides] = await Promise.all([
      getHstoraProducts(),
      PanelItemPrice.find({ panelOwnerId: userId, itemType: 'hstora' }).select('itemId finalPrice').lean(),
      HstoraPriceOverride.find({}).select('hstoraProductId customBasePrice').lean(),
    ]);

    const priceMap = new Map(panelPrices.map((p: any) => [p.itemId, p.finalPrice]));
    const adminOverrideMap = new Map(adminOverrides.map((o: any) => [o.hstoraProductId, o.customBasePrice]));

    const items = listings.map((listing) => {
      const adminOverride = adminOverrideMap.get(String(listing.id));
      const realCurrentPrice =
        listing.currency && listing.currency.toUpperCase() !== 'USD'
          ? (listing.price || 0)
          : toNgn(listing.price || 0);
      // Same floor as /api/logs/products - an admin override can never
      // drag the base price below HStora's real current price, so what
      // panel owners see here as their "normal price" always matches
      // what actually gets charged.
      const basePrice = adminOverride !== undefined ? Math.max(adminOverride, realCurrentPrice) : realCurrentPrice;
      return {
        itemId: String(listing.id),
        productName: listing.name,
        category: inferHstoraCategory(listing.name, listing as unknown as Record<string, any>),
        defaultPrice: applyPanelMarkup(computeMarkup(basePrice, markups.accounts), panelPercent),
        yourFinalPrice: priceMap.get(String(listing.id)) ?? null,
      };
    });

    return NextResponse.json({ success: true, items });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'HStora network error', items: [] }, { status: 500 });
  }
}
