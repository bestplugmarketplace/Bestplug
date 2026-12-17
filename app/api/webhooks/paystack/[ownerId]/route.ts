import { NextResponse } from 'next/server';
import { confirmPayment, verifyWebhookSignature } from '@/lib/panelGateway';

export const dynamic = 'force-dynamic';

// Each reseller sets https://<site>/api/webhooks/paystack/<their id> in
// their Paystack dashboard, so payments are credited even if the customer
// closes the page before returning.
export async function POST(request: Request, { params }: { params: Promise<{ ownerId: string }> }) {
  const { ownerId } = await params;
  const raw = await request.text();
  const ok = await verifyWebhookSignature(ownerId, raw, request.headers.get('x-paystack-signature')).catch(() => false);
  if (!ok) return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });

  let event: any = {};
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ received: true });
  }
  const ref = event?.data?.reference;
  if (event?.event === 'charge.success' && typeof ref === 'string' && ref.startsWith('SSP-')) {
    try {
      await confirmPayment(ownerId, ref);
    } catch (e) {
      console.error('Reseller Paystack webhook credit failed:', e instanceof Error ? e.message : e);
      return NextResponse.json({ error: 'retry' }, { status: 500 });
    }
  }
  return NextResponse.json({ received: true });
}
