import { runAfterResponse } from '@/lib/background';
import { sweepStockAlerts } from '@/lib/stockAlerts';
import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import CatalogProduct from '@/models/CatalogProduct';

export const dynamic = 'force-dynamic';

// Mirrors app/api/seller/products/[id]/restock/route.ts exactly - the
// physical-goods equivalent of the existing digital stock/bulk-CSV
// routes, which never applied to physical items at all (they'd have
// created useless CatalogItem rows a physical purchase never touches).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const { id } = await params;
  const { quantity } = await request.json();
  const numericQuantity = parseInt(String(quantity), 10);
  if (isNaN(numericQuantity) || numericQuantity <= 0) {
    return NextResponse.json({ success: false, error: 'Please enter a positive quantity' }, { status: 400 });
  }

  const product = await CatalogProduct.findOneAndUpdate(
    { _id: id, productType: 'physical' },
    { $inc: { physicalStock: numericQuantity } },
    { returnDocument: 'after' }
  );

  if (!product) {
    return NextResponse.json({ success: false, error: 'Physical product not found' }, { status: 404 });
  }

  // Tell customers who asked to be notified (runs after the response is sent).
  runAfterResponse(() => sweepStockAlerts('catalog'));

  return NextResponse.json({ success: true, physicalStock: product.physicalStock });
}
