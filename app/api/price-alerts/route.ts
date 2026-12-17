import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { subscribePrice, unsubscribePrice, watching } from '@/lib/priceAlerts';

export const dynamic = 'force-dynamic';

// GET ?productId= -> { watching }; POST { productId } -> watch; DELETE { productId } -> stop.
export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: true, watching: false });
  const productId = new URL(request.url).searchParams.get('productId') || '';
  return NextResponse.json({ success: true, watching: await watching(userId, productId) });
}

export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login', needLogin: true }, { status: 401 });
  const { productId } = await request.json().catch(() => ({}));
  const r = await subscribePrice(userId, String(productId || ''));
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  return NextResponse.json({ success: true, watching: true, price: r.price });
}

export async function DELETE(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const { productId } = await request.json().catch(() => ({}));
  await unsubscribePrice(userId, String(productId || ''));
  return NextResponse.json({ success: true, watching: false });
}
