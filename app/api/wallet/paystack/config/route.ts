import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { gatewayForCustomer } from '@/lib/panelGateway';

export const dynamic = 'force-dynamic';

// Whether this customer's store takes payments through its own Paystack.
export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: true, available: false });
  const gw = await gatewayForCustomer(userId).catch(() => null);
  return NextResponse.json({ success: true, available: !!gw, storeName: gw?.displayName || null });
}
