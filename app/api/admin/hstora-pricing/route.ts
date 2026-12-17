import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import HstoraPriceOverride from '@/models/HstoraPriceOverride';
import { getAllProducts as getHstoraProducts, inferHstoraCategory } from '@/lib/hstora';
import { toNgn, getMarkups } from '@/lib/pricing';

export const dynamic = 'force-dynamic';

// Lists every live HStora product (with its real current base price)
// alongside any override already set - this is the admin's "browse and
// search" view, separate from the customer-facing /api/logs/products
// which applies markup and doesn't expose the raw base price at all.
export async function GET(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const [listings, overrides, markups] = await Promise.all([
    getHstoraProducts(),
    HstoraPriceOverride.find({}).lean(),
    getMarkups(),
  ]);

  const overrideMap = new Map(overrides.map((o: any) => [o.hstoraProductId, o.customBasePrice]));

  const products = listings.map((listing) => {
    const realBasePrice =
      listing.currency && listing.currency.toUpperCase() !== 'USD'
        ? (listing.price || 0)
        : toNgn(listing.price || 0);
    return {
      hstoraProductId: String(listing.id),
      name: listing.name,
      category: inferHstoraCategory(listing.name, listing as unknown as Record<string, any>),
      realBasePrice: Math.round(realBasePrice * 100) / 100,
      customBasePrice: overrideMap.get(String(listing.id)) ?? null,
    };
  });

  return NextResponse.json({ success: true, products, adminMarkupPercent: markups.accounts });
}

// Sets (or clears, if blank) a specific HStora product's base price
// override - read by app/api/logs/products, app/api/logs/products/[id],
// and app/api/logs/buy at every price computation point.
export async function PATCH(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const { hstoraProductId, productName, customBasePrice } = await request.json();
  if (!hstoraProductId) {
    return NextResponse.json({ success: false, error: 'hstoraProductId is required' }, { status: 400 });
  }

  if (customBasePrice === null || customBasePrice === undefined || customBasePrice === '') {
    await HstoraPriceOverride.deleteOne({ hstoraProductId: String(hstoraProductId) });
    return NextResponse.json({ success: true, customBasePrice: null });
  }

  const numericPrice = parseFloat(String(customBasePrice));
  if (isNaN(numericPrice) || numericPrice <= 0) {
    return NextResponse.json({ success: false, error: 'Enter a positive number, or leave blank to remove the override' }, { status: 400 });
  }

  await HstoraPriceOverride.findOneAndUpdate(
    { hstoraProductId: String(hstoraProductId) },
    { hstoraProductId: String(hstoraProductId), productName: productName || 'Unknown product', customBasePrice: numericPrice },
    { upsert: true }
  );

  return NextResponse.json({ success: true, customBasePrice: numericPrice });
}
