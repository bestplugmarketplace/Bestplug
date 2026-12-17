import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import LogDispute from '@/models/LogDispute';
import { verifyAdmin } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await dbConnect();
  const admin = await verifyAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const disputes = await LogDispute.find({})
    .sort({ updatedAt: -1 })
    .populate('userId', 'name email')
    .lean();
  return NextResponse.json({ success: true, disputes });
}
