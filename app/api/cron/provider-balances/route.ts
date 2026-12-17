import { NextResponse } from 'next/server';
import { checkProviderBalances } from '@/lib/providerBalances';

export const dynamic = 'force-dynamic';

// Daily check (see vercel.json) so you still get warned on quiet days.
// Vercel sends `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const balances = await checkProviderBalances({ force: true });
  return NextResponse.json({ success: true, checked: balances.length });
}
