import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { prepaidSummary, topUpPrepaid, type TopUpSource } from '@/lib/panelPrepaid';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const summary = await prepaidSummary(userId);
  if (!summary) return NextResponse.json({ success: false, error: 'You do not have a panel yet.' }, { status: 400 });
  return NextResponse.json({ success: true, ...summary });
}

// { amount, source: 'wallet' | 'earnings' }
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const source: TopUpSource = body.source === 'earnings' ? 'earnings' : 'wallet';
  const r = await topUpPrepaid(userId, Number(body.amount), source);
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  return NextResponse.json({ success: true, ...r });
}

// { alertThreshold }
export async function PATCH(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const t = Math.round(Number(body.alertThreshold));
  if (!Number.isFinite(t) || t < 0 || t > 10_000_000) {
    return NextResponse.json({ success: false, error: 'Enter an amount of 0 or more (0 = no alerts)' }, { status: 400 });
  }
  await dbConnect();
  const r = await User.updateOne({ _id: userId, 'panelOwner.slug': { $exists: true, $ne: null } }, { $set: { 'panelOwner.prepaidAlertThreshold': t } });
  if (!r.matchedCount) return NextResponse.json({ success: false, error: 'You do not have a panel yet.' }, { status: 400 });
  return NextResponse.json({ success: true, alertThreshold: t });
}
