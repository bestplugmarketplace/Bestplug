import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import CatalogProduct from '@/models/CatalogProduct';
import { getStockMap, getStock } from '@/lib/getProductStock';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';

export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  const { percent: panelPercent } = await getPanelMarkup(userId, 'catalog');

  // Only YOUR OWN catalog - a seller-listed marketplace product
  // (sellerId set) was showing up here too before this fix, duplicated
  // between /catalog and /marketplace with two different (and
  // conflicting) stock numbers between the two pages.
  // Capped rather than unbounded - this is a public browse endpoint with
  // no pagination yet, so without a limit it would return every active
  // product ever created as the catalog keeps growing. 500 is generous
  // enough that it's a no-op today, and only becomes a real ceiling once
  // this genuinely needs pagination added.
  const products = await CatalogProduct.find({ active: true, sellerId: null }).sort({ createdAt: -1 }).limit(500).lean();
  const stockMap = await getStockMap(products);

  const withStock = products.map((p: any) => ({
    id: String(p._id),
    name: p.name,
    category: p.category,
    price: applyPanelMarkup(p.price, panelPercent),
    description: p.description,
    instructions: p.instructions,
    imageUrl: p.imageUrl || '',
    productType: p.productType || 'digital',
    stock: getStock(p, stockMap),
  }));

  return NextResponse.json({ success: true, products: withStock });
}
