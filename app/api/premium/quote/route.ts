import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { requestQuote } from '@/lib/premium';
import { checkRateLimit } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

// { productId, optionId?, recipient, note? } -> opens a support ticket.
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const limit = await checkRateLimit(`premium-quote:${userId}`, 5, 60 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ success: false, error: 'Too many requests - please wait for our reply.' }, { status: 429 });
  const r = await requestQuote(userId, await request.json().catch(() => ({})));
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: r.status });
  return NextResponse.json({ success: true, ticketId: r.ticketId });
}
