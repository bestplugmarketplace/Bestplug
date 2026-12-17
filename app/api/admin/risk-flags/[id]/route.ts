import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import RiskFlag from '@/models/RiskFlag';

// Marks a flag dismissed (false positive / no action needed) or actioned
// (admin did something about it, e.g. suspended the user separately via
// the existing /admin/users suspend action). This endpoint only tracks
// the flag's own status - it deliberately does NOT suspend users itself,
// so "actioning" a flag is always a distinct, deliberate admin decision.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await params;
  const { status } = await request.json();
  if (!['open', 'dismissed', 'actioned'].includes(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  await dbConnect();
  const flag = await RiskFlag.findByIdAndUpdate(
    id,
    { status, reviewedBy: admin._id, reviewedAt: new Date() },
    { new: true }
  );

  if (!flag) return NextResponse.json({ error: 'Flag not found' }, { status: 404 });

  return NextResponse.json({ success: true, flag });
}
