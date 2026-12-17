import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { adminOrders } from '@/lib/premium';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const status = new URL(request.url).searchParams.get('status') || 'pending';
  return NextResponse.json({ success: true, orders: await adminOrders(status) });
}
