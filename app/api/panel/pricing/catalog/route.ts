import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import CatalogProduct from '@/models/CatalogProduct';
import CatalogItem from '@/models/CatalogItem';
import PanelItemPrice from '@/models/PanelItemPrice';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';

export const dynamic = 'force-dynamic';

// Lists a panel owner's own available catalog units (grouped by
// product), each with the price their customers would pay by default
// (their regular panel markup applied) alongside any final price
// they've set for that specific unit themselves.
export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  await dbConnect();
  const user = await User.findById(userId).select('panelOwner');
  if (!user?.panelOwner || user.panelOwner.status !== 'approved') {
    return NextResponse.json({ success: false, error: 'Not an approved panel owner' }, { status: 403 });
  }

  const { percent: panelPercent } = await getPanelMarkup(userId, 'catalog');

  const [products, panelPrices] = await Promise.all([
    CatalogProduct.find({ active: true }).select('name price').lean(),
    PanelItemPrice.find({ panelOwnerId: userId, itemType: 'catalog' }).select('itemId finalPrice').lean(),
  ]);

  const priceMap = new Map(panelPrices.map((p: any) => [p.itemId, p.finalPrice]));
  const productMap = new Map(products.map((p: any) => [String(p._id), p]));

  const units = await CatalogItem.find({
    productId: { $in: products.map((p: any) => p._id) },
    status: 'available',
  })
    .select('_id productId customPrice')
    .limit(300)
    .lean();

  const items = units.map((u: any) => {
    const product = productMap.get(String(u.productId));
    const unitBasePrice = u.customPrice ?? product?.price ?? 0;
    return {
      itemId: String(u._id),
      productName: product?.name || 'Unknown product',
      defaultPrice: applyPanelMarkup(unitBasePrice, panelPercent),
      yourFinalPrice: priceMap.get(String(u._id)) ?? null,
    };
  });

  return NextResponse.json({ success: true, items });
}
