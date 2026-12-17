import { runAfterResponse } from '@/lib/background';
import { sweepStockAlerts } from '@/lib/stockAlerts';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { verifyAdmin } from '@/lib/adminAuth';
import CatalogProduct from '@/models/CatalogProduct';
import CatalogItem from '@/models/CatalogItem';

export async function POST(request: Request) {
  await dbConnect();
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { productId, credentialsList } = await request.json();
  if (!productId || !credentialsList) {
    return NextResponse.json({ success: false, error: 'productId and credentialsList are required' }, { status: 400 });
  }

  const product = await CatalogProduct.findById(productId);
  if (!product) return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });

  const lines: string[] = String(credentialsList)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return NextResponse.json({ success: false, error: 'No valid lines found' }, { status: 400 });
  }

  // Optional " | https://..." and/or " | 1500" segments on any line add a
  // per-unit preview link and/or a per-unit price override - checked by
  // type (URL vs a plain positive number), and peeled off from the END
  // of the line rather than split on every pipe, so credentials that
  // happen to contain a pipe character themselves are never corrupted -
  // same safety principle as the original single-segment design, just
  // extended to allow up to 2 trailing metadata segments in either order.
  // Fully backward compatible - a line with no trailing URL/number
  // segments is just credentials, exactly as before.
  const docs = lines.map((line) => {
    const segments = line.split('|').map((s) => s.trim());
    let previewUrl: string | undefined;
    let customPrice: number | undefined;

    while (segments.length > 1) {
      const last = segments[segments.length - 1];
      if (previewUrl === undefined && /^https?:\/\/.+/.test(last)) {
        previewUrl = last;
        segments.pop();
      } else if (customPrice === undefined && /^\d+(\.\d+)?$/.test(last) && parseFloat(last) > 0) {
        customPrice = parseFloat(last);
        segments.pop();
      } else {
        break; // doesn't match either pattern - stop, the rest is credentials
      }
    }

    const credentials = segments.join('|'); // rejoin in case credentials themselves had a pipe
    return { productId, credentials, previewUrl, customPrice, status: 'available' as const };
  });
  await CatalogItem.insertMany(docs);

  // Tell customers who asked to be notified (runs after the response is sent).
  runAfterResponse(() => sweepStockAlerts('catalog'));

  return NextResponse.json({ success: true, added: docs.length });
}
