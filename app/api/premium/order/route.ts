import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { placeOrder } from '@/lib/premium';

export const dynamic = 'force-dynamic';

// { productId, optionId, recipient, note? }
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const r = await placeOrder(userId, body);
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: r.status });
  return NextResponse.json({ success: true, orderId: r.orderId, price: r.price, newBalance: r.newBalance, status: 'pending' });
}
