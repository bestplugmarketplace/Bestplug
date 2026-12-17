import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { POST as placeOrder } from '@/app/api/smm/order/route';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_LINKS = 50;

// Bulk boosting: one service, many links, same quantity each.
// Every line goes through the normal order route one after another, so it
// gets the same balance checks, refunds, cool-downs, receipts and panel
// pricing as a single order. Stops early once the wallet runs out.
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const service = String(body.service || '');
  const quantity = Number(body.quantity);
  const links: string[] = [...new Set<string>(
    (Array.isArray(body.links) ? body.links : String(body.links || '').split(/\r?\n/))
      .map((l: unknown) => String(l).trim())
      .filter(Boolean),
  )];
  if (!service) return NextResponse.json({ success: false, error: 'Choose a service' }, { status: 400 });
  if (!(quantity > 0)) return NextResponse.json({ success: false, error: 'Enter a quantity' }, { status: 400 });
  if (!links.length) return NextResponse.json({ success: false, error: 'Paste at least one link' }, { status: 400 });
  if (links.length > MAX_LINKS) return NextResponse.json({ success: false, error: `Up to ${MAX_LINKS} links at a time` }, { status: 400 });

  const auth = request.headers.get('authorization') || '';
  const cookie = request.headers.get('cookie') || '';
  const results: { link: string; success: boolean; orderId?: string; error?: string }[] = [];
  let stopped = false;

  for (const link of links) {
    if (stopped) {
      results.push({ link, success: false, error: 'Skipped - not enough balance' });
      continue;
    }
    const sub = new Request(new URL('/api/smm/order', request.url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authorization: auth, cookie },
      body: JSON.stringify({ service, link, quantity }),
    });
    try {
      const res = await placeOrder(sub);
      const d: any = await res.json().catch(() => ({}));
      if (d.success) results.push({ link, success: true, orderId: String(d.orderId ?? '') });
      else {
        results.push({ link, success: false, error: d.error || 'Failed' });
        if (/insufficient/i.test(String(d.error)) || d.cooldown) stopped = true;
      }
    } catch {
      results.push({ link, success: false, error: 'Failed' });
    }
  }

  const ok = results.filter((r) => r.success).length;
  return NextResponse.json({ success: ok > 0, placed: ok, failed: results.length - ok, results });
}
