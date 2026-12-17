import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import RiskFlag from '@/models/RiskFlag';

export const dynamic = 'force-dynamic';

// Lists risk flags for the admin panel - open flags first (most recent
// first within each), then everything else. Populates basic user info so
// the admin doesn't need a second lookup per row.
export async function GET(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get('status');

  const query: Record<string, any> = {};
  if (statusFilter && ['open', 'dismissed', 'actioned'].includes(statusFilter)) {
    query.status = statusFilter;
  }

  const flags = await RiskFlag.find(query)
    .populate('userId', 'name email suspended')
    .sort({ status: 1, createdAt: -1 })
    .limit(200)
    .lean();

  const openCount = await RiskFlag.countDocuments({ status: 'open' });

  return NextResponse.json({ success: true, flags, openCount });
}
