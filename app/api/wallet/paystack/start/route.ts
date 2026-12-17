import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { startPayment } from '@/lib/panelGateway';

export const dynamic = 'force-dynamic';

// { amount } -> { url } to send the customer to Paystack checkout.
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const origin = new URL(request.url).origin;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const base = host ? `https://${host}` : origin;
  const r = await startPayment(userId, Number(body.amount), `${base}/fund`);
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  return NextResponse.json({ success: true, url: r.url, reference: r.reference });
}
