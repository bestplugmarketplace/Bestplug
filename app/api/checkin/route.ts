import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { checkIn, checkinStatus } from '@/lib/checkin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false }, { status: 401 });
  return NextResponse.json({ success: true, ...(await checkinStatus(userId)) });
}

export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const r = await checkIn(userId);
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  return NextResponse.json({ success: true, ...r });
}
