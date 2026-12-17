import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { getClientIp } from '@/lib/rateLimit';
import { HANDLE_RE, lookupAccount, setRequestGate, type AccountResult } from '@/lib/twitterData';
import { X_CHECK, RUN_ID_RE, takeFree, returnFree, debit, refund, recordRun, waitForProviderSlot } from '@/lib/xCheckBilling';

setRequestGate(waitForProviderSlot);

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_PER_REQUEST = 25;
const CONCURRENCY = 5;

async function runAll(handles: string[]): Promise<AccountResult[]> {
  const out: AccountResult[] = new Array(handles.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(X_CHECK.minIntervalMs() > 0 ? 1 : CONCURRENCY, handles.length) }, async () => {
      while (next < handles.length) {
        const i = next++;
        try {
          out[i] = await lookupAccount(handles[i]);
        } catch {
          out[i] = { handle: handles[i], status: 'unknown', note: 'Check failed' };
        }
      }
    })
  );
  return out;
}

// Body: { handles: string[] (usernames only, max 25), paid: boolean, runId?: string }
// Free: uses today's free allowance (by account, or by IP for guests).
// Paid: charges the wallet per account; accounts that come back "unknown" are refunded.
export async function POST(request: Request) {
  if (!X_CHECK.configured()) {
    return NextResponse.json({ error: 'The X checker is not switched on yet.' }, { status: 503 });
  }
  const body = await request.json().catch(() => ({}));
  const handles: string[] = Array.isArray(body.handles)
    ? [...new Set(body.handles.filter((h: any) => typeof h === 'string' && HANDLE_RE.test(h)) as string[])].slice(0, X_CHECK.minIntervalMs() > 0 ? 2 : MAX_PER_REQUEST)
    : [];
  if (!handles.length) return NextResponse.json({ error: 'No valid usernames' }, { status: 400 });

  const userId = await getUserId(request);

  if (body.paid) {
    if (!X_CHECK.paidEnabled()) return NextResponse.json({ error: 'Paid checks are not available yet.' }, { status: 403 });
    if (!userId) return NextResponse.json({ error: 'Log in to run paid checks' }, { status: 401 });
    const runId = String(body.runId || '');
    if (!RUN_ID_RE.test(runId)) return NextResponse.json({ error: 'Bad run id' }, { status: 400 });
    const price = X_CHECK.statusPrice();
    const cost = price * handles.length;
    if (!(await debit(userId, cost))) {
      return NextResponse.json({ error: 'Insufficient funds', insufficient: true }, { status: 402 });
    }
    let results: AccountResult[];
    try {
      results = await runAll(handles);
    } catch (e) {
      await refund(userId, cost);
      return NextResponse.json({ error: 'Check failed - you were not charged.' }, { status: 500 });
    }
    const unknown = results.filter((r) => r.status === 'unknown').length;
    await refund(userId, price * unknown);
    const charged = price * (handles.length - unknown);
    await recordRun(userId, runId, 'status', charged, handles.length - unknown);
    return NextResponse.json({ success: true, results, charged });
  }

  const who = userId ? `u:${userId}` : `ip:${getClientIp(request)}`;
  const granted = await takeFree('status', who, handles.length);
  if (!granted) {
    return NextResponse.json({ error: 'Free checks used up for today', freeUsedUp: true }, { status: 429 });
  }
  const results = await runAll(handles.slice(0, granted));
  await returnFree('status', who, results.filter((r) => r.status === 'unknown').length);
  return NextResponse.json({ success: true, results, charged: 0, skipped: handles.length - granted });
}
