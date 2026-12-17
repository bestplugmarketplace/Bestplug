import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { confirmPayment, gatewayForCustomer } from '@/lib/panelGateway';

export const dynamic = 'force-dynamic';

// { reference } - called when the customer returns from Paystack.
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const { reference } = await request.json().catch(() => ({}));
  const gw = await gatewayForCustomer(userId);
  if (!gw) return NextResponse.json({ success: false, error: 'Card payments are not available here.' }, { status: 400 });
  const r = await confirmPayment(gw.ownerId, String(reference || ''));
  if (!r.ok) return NextResponse.json({ success: false, pending: (r as any).pending || false, error: r.error }, { status: 400 });
  if (r.customerId !== userId) return NextResponse.json({ success: false, error: 'This payment belongs to another account' }, { status: 403 });
  return NextResponse.json({ success: true, amount: r.amount, newBalance: r.newBalance, alreadyCredited: r.alreadyCredited });
}
