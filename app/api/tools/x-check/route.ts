import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { getClientIp } from '@/lib/rateLimit';
import { X_CHECK, freeLeft } from '@/lib/xCheckBilling';

export const dynamic = 'force-dynamic';

// Prices, today's remaining free checks, and whether the tool is switched on.
export async function GET(request: Request) {
  const userId = await getUserId(request);
  const who = userId ? `u:${userId}` : `ip:${getClientIp(request)}`;
  const [statusLeft, visibilityLeft] = await Promise.all([freeLeft('status', who), freeLeft('visibility', who)]);
  return NextResponse.json({
    success: true,
    configured: X_CHECK.configured(),
    paidEnabled: X_CHECK.paidEnabled(),
    // How many usernames the page should send per request (small when requests must be spaced out).
    batch: X_CHECK.minIntervalMs() > 0 ? 2 : 25,
    slow: X_CHECK.minIntervalMs() > 0,
    loggedIn: !!userId,
    prices: { status: X_CHECK.statusPrice(), visibility: X_CHECK.visibilityPrice() },
    free: { statusPerDay: X_CHECK.freeStatusPerDay(), visibilityPerDay: X_CHECK.freeVisibilityPerDay(), statusLeft, visibilityLeft },
  });
}
