import { NextResponse } from 'next/server';
import { syncSmmOrders } from '@/lib/smmSync';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Every 30 minutes (vercel.json): refunds SMM orders the provider cancelled,
// refunded or only partly delivered.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ success: true, ...(await syncSmmOrders()) });
}
