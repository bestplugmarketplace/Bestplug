import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import { subscribe, unsubscribe, listAlerts, MAX_ALERTS_PER_USER, type AlertType } from '@/lib/stockAlerts';

export const dynamic = 'force-dynamic';

const isType = (t: any): t is AlertType => t === 'account' || t === 'catalog';

// The signed-in customer's "notify me when back in stock" requests.
export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  await dbConnect();
  return NextResponse.json({ success: true, alerts: await listAlerts(userId) });
}

// Body: { productId, type }. The product's name and stock are looked up on the server.
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const productId = typeof body.productId === 'string' ? body.productId.slice(0, 100) : '';
  if (!productId || !isType(body.type)) {
    return NextResponse.json({ success: false, error: 'productId and a valid type are required' }, { status: 400 });
  }
  await dbConnect();
  let result;
  try {
    result = await subscribe(userId, body.type, productId);
  } catch (e: any) {
    console.error('[stock-alerts] subscribe failed:', e?.message || e);
    return NextResponse.json({ success: false, error: 'Could not check this product right now. Please try again.' }, { status: 503 });
  }
  if (result.ok) return NextResponse.json({ success: true, name: result.name });
  if (result.reason === 'in_stock') {
    return NextResponse.json({ success: false, inStock: true, error: 'Good news: this is in stock right now.' }, { status: 409 });
  }
  if (result.reason === 'limit') {
    return NextResponse.json(
      { success: false, error: `You can have up to ${MAX_ALERTS_PER_USER} stock alerts. Remove one to add another.` },
      { status: 400 }
    );
  }
  return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
}

// Body: { productId, type }
export async function DELETE(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (typeof body.productId !== 'string' || !isType(body.type)) {
    return NextResponse.json({ success: false, error: 'productId and a valid type are required' }, { status: 400 });
  }
  await dbConnect();
  await unsubscribe(userId, body.type, body.productId.slice(0, 100));
  return NextResponse.json({ success: true });
}
