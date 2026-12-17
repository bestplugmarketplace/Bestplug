import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { sweepStaleNumbers } from '@/lib/numberRefund';

export const dynamic = 'force-dynamic';

// Daily backstop (see vercel.json): refunds virtual numbers that never got a
// code, for buyers who closed the page and never came back. Vercel sends
// `Authorization: Bearer $CRON_SECRET`; without CRON_SECRET set this refuses.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  await dbConnect();
  const refunded = await sweepStaleNumbers(undefined, 50);
  return NextResponse.json({ success: true, refunded });
}
