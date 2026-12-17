import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import Withdrawal from '@/models/Withdrawal';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const withdrawals = await Withdrawal.find()
    .sort({ createdAt: -1 })
    .populate('userId', 'name email')
    .limit(100)
    .lean();

  return NextResponse.json({ success: true, withdrawals });
}
