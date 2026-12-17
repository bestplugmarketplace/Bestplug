import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { verifyAdmin } from '@/lib/adminAuth';
import CatalogProduct from '@/models/CatalogProduct';
import CatalogItem from '@/models/CatalogItem';

export async function GET(request: Request) {
  await dbConnect();
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const products = await CatalogProduct.find().sort({ createdAt: -1 }).lean();

  const counts = await CatalogItem.aggregate([
    { $group: { _id: { productId: '$productId', status: '$status' }, count: { $sum: 1 } } },
  ]);

  const countMap: Record<string, { available: number; sold: number }> = {};
  for (const c of counts) {
    const pid = String(c._id.productId);
    if (!countMap[pid]) countMap[pid] = { available: 0, sold: 0 };
    countMap[pid][c._id.status as 'available' | 'sold'] = c.count;
  }

  const withCounts = products.map((p: any) => ({
    ...p,
    // For a physical product this CatalogItem-based count is always 0/0
    // - physical purchases decrement physicalStock directly and never
    // create a CatalogItem row at all, so those were always meaningless
    // for physical items before this fix.
    availableCount: p.productType === 'physical' ? (p.physicalStock ?? 0) : countMap[String(p._id)]?.available || 0,
    soldCount: p.productType === 'physical' ? null : countMap[String(p._id)]?.sold || 0,
  }));

  return NextResponse.json({ success: true, products: withCounts });
}

export async function POST(request: Request) {
  await dbConnect();
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { name, category, price, description, instructions, imageUrl, productType, physicalStock } = await request.json();

  if (!name || !category || price === undefined || price === null) {
    return NextResponse.json({ success: false, error: 'Name, category, and price are required' }, { status: 400 });
  }
  const numericPrice = parseFloat(String(price));
  if (isNaN(numericPrice) || numericPrice <= 0) {
    return NextResponse.json({ success: false, error: 'Price must be a positive number' }, { status: 400 });
  }

  const normalizedType: 'digital' | 'physical' = productType === 'physical' ? 'physical' : 'digital';

  // Same validation as ticket screenshot attachments - re-checked here
  // since a client-side size check can be bypassed.
  let cleanImageUrl = '';
  if (imageUrl) {
    const isImageDataUri = /^data:image\/(png|jpe?g|webp|gif);base64,/.test(imageUrl);
    const approxBytes = (imageUrl.length * 3) / 4;
    if (!isImageDataUri) {
      return NextResponse.json({ success: false, error: 'Product image must be an image' }, { status: 400 });
    }
    if (approxBytes > 5 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'Product image must be under 5MB' }, { status: 400 });
    }
    cleanImageUrl = imageUrl;
  }

  // Same requirement as the seller marketplace flow - a physical item
  // without a photo isn't something a buyer can reasonably judge before
  // paying.
  if (normalizedType === 'physical' && !cleanImageUrl) {
    return NextResponse.json({ success: false, error: 'A product photo is required for physical items' }, { status: 400 });
  }

  let numericStock = 0;
  if (normalizedType === 'physical') {
    numericStock = parseInt(String(physicalStock), 10);
    if (isNaN(numericStock) || numericStock < 0) {
      return NextResponse.json({ success: false, error: 'Please enter a valid stock quantity' }, { status: 400 });
    }
  }

  const product = await CatalogProduct.create({
    name: String(name).trim(),
    category: String(category).trim(),
    price: numericPrice,
    description: description || '',
    instructions: instructions || '',
    imageUrl: cleanImageUrl,
    productType: normalizedType,
    physicalStock: normalizedType === 'physical' ? numericStock : 0,
    active: true,
    // No sellerId, no approvalStatus gate - this is YOUR OWN catalog,
    // so unlike seller listings, it's live immediately, exactly as
    // every product you've ever added here has always worked.
  });

  return NextResponse.json({ success: true, product });
}
