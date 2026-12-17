import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { myOrders } from '@/lib/premium';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  return NextResponse.json({ success: true, orders: await myOrders(userId) });
}
