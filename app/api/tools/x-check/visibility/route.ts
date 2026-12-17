import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { getClientIp } from '@/lib/rateLimit';
import { HANDLE_RE, checkVisibility, setRequestGate } from '@/lib/twitterData';
import { X_CHECK, RUN_ID_RE, takeFree, returnFree, debit, refund, recordRun, waitForProviderSlot } from '@/lib/xCheckBilling';

setRequestGate(waitForProviderSlot);

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Body: { handle: string, hashtag?: string, paid: boolean, runId?: string }
// One account per request. A result of "unknown" is never charged.
export async function POST(request: Request) {
  if (!X_CHECK.configured()) {
    return NextResponse.json({ error: 'The X checker is not switched on yet.' }, { status: 503 });
  }
  const body = await request.json().catch(() => ({}));
  const handle = typeof body.handle === 'string' ? body.handle : '';
  if (!HANDLE_RE.test(handle)) return NextResponse.json({ error: 'Enter a valid X username' }, { status: 400 });
  const hashtag = typeof body.hashtag === 'string' ? body.hashtag.slice(0, 61) : '';

  const userId = await getUserId(request);

  if (body.paid) {
    if (!X_CHECK.paidEnabled()) return NextResponse.json({ error: 'Paid checks are not available yet.' }, { status: 403 });
    if (!userId) return NextResponse.json({ error: 'Log in to run paid checks' }, { status: 401 });
    const runId = String(body.runId || '');
    if (!RUN_ID_RE.test(runId)) return NextResponse.json({ error: 'Bad run id' }, { status: 400 });
    const price = X_CHECK.visibilityPrice();
    if (!(await debit(userId, price))) {
      return NextResponse.json({ error: 'Insufficient funds', insufficient: true }, { status: 402 });
    }
    let result;
    try {
      result = await checkVisibility(handle, hashtag);
    } catch (e) {
      await refund(userId, price);
      return NextResponse.json({ error: 'Check failed - you were not charged.' }, { status: 500 });
    }
    if (result.verdict === 'unknown') {
      await refund(userId, price);
      return NextResponse.json({ success: true, result, charged: 0 });
    }
    await recordRun(userId, runId, 'visibility', price, 1);
    return NextResponse.json({ success: true, result, charged: price });
  }

  const who = userId ? `u:${userId}` : `ip:${getClientIp(request)}`;
  if (!(await takeFree('visibility', who, 1))) {
    return NextResponse.json({ error: 'Free visibility check used up for today', freeUsedUp: true }, { status: 429 });
  }
  let result;
  try {
    result = await checkVisibility(handle, hashtag);
  } catch {
    await returnFree('visibility', who, 1);
    return NextResponse.json({ error: 'Check failed. Try again.' }, { status: 500 });
  }
  if (result.verdict === 'unknown') await returnFree('visibility', who, 1);
  return NextResponse.json({ success: true, result, charged: 0 });
}
