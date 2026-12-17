import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { sweepStockAlerts } from '@/lib/stockAlerts';
import { refreshHstoraProducts } from '@/lib/hstora';
import { sweepPriceAlerts } from '@/lib/priceAlerts';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Every 10 minutes (see vercel.json): sends "back in stock" alerts for
// products customers asked to be notified about. Vercel sends
// `Authorization: Bearer $CRON_SECRET`; without CRON_SECRET this refuses.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  await dbConnect();
  // Also keeps the shared product snapshot warm, so customers always get
  // the product list instantly (lib/hstora.ts).
  const products = await refreshHstoraProducts().catch(() => null);
  const result = await sweepStockAlerts();
  const prices = await sweepPriceAlerts().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  return NextResponse.json({ success: true, products, ...result, priceAlerts: prices });
}
