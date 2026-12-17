import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

// Sets (or clears, if limit is null/0) a trusted reseller's personal API
// rate limit override - read by lib/auth.ts on every API-key request.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const { id } = await params;
  const { limitPerMinute } = await request.json();

  const numericLimit = limitPerMinute === null || limitPerMinute === undefined || limitPerMinute === '' ? null : parseInt(String(limitPerMinute), 10);
  if (numericLimit !== null && (isNaN(numericLimit) || numericLimit <= 0)) {
    return NextResponse.json({ success: false, error: 'Enter a positive number, or leave blank to reset to the default (60/min)' }, { status: 400 });
  }

  const user = await User.findByIdAndUpdate(
    id,
    numericLimit === null ? { $unset: { apiRateLimitOverride: '' } } : { $set: { apiRateLimitOverride: numericLimit } },
    { returnDocument: 'after' }
  );

  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });

  return NextResponse.json({ success: true, apiRateLimitOverride: user.apiRateLimitOverride ?? null });
}
