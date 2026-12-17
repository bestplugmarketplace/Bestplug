import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import CatalogItem from '@/models/CatalogItem';
import CatalogProduct from '@/models/CatalogProduct';
import PanelItemPrice from '@/models/PanelItemPrice';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';

export const dynamic = 'force-dynamic';

// Lists a catalog product's available units for the "pick which specific
// one you want" preview flow - deliberately returns ONLY id, previewUrl,
// and price, never credentials, since this is called before purchase
// and credentials must only ever be revealed after a successful buy.
// Price priority per unit, highest first: (1) the panel owner's own
// final price for this specific unit, if this is a panel purchase and
// they've set one - used exactly as typed, no markup stacked on it,
// per their explicit request; (2) your customPrice override with panel
// markup applied on top; (3) the product's regular price with panel
// markup applied on top.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getUserId(request);
  const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'catalog');

  await dbConnect();
  const [units, product] = await Promise.all([
    CatalogItem.find({ productId: id, status: 'available' }).select('_id previewUrl customPrice').limit(100).lean(),
    CatalogProduct.findById(id).select('price').lean(),
  ]);

  const basePrice = (product as any)?.price ?? 0;

  // Fetched once for all units in this listing rather than one query
  // per unit - a panel owner having set their own prices is expected
  // to be common enough (unlike the admin override case) to be worth
  // batching up front.
  let panelPriceMap = new Map<string, number>();
  if (panelOwnerId) {
    const panelPrices = await PanelItemPrice.find({
      panelOwnerId,
      itemType: 'catalog',
      itemId: { $in: units.map((u: any) => String(u._id)) },
    })
      .select('itemId finalPrice')
      .lean();
    panelPriceMap = new Map(panelPrices.map((p: any) => [p.itemId, p.finalPrice]));
  }

  return NextResponse.json({
    success: true,
    units: units.map((u: any) => {
      const panelFinalPrice = panelPriceMap.get(String(u._id));
      if (panelFinalPrice !== undefined) {
        return { id: String(u._id), previewUrl: u.previewUrl || null, price: panelFinalPrice };
      }
      const unitBasePrice = u.customPrice ?? basePrice;
      return {
        id: String(u._id),
        previewUrl: u.previewUrl || null,
        price: applyPanelMarkup(unitBasePrice, panelPercent),
      };
    }),
  });
}
