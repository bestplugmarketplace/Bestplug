import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import LogDispute from '@/models/LogDispute';
import { verifyAdmin } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await dbConnect();
  const admin = await verifyAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const dispute = await LogDispute.findById(id).populate('userId', 'name email');
  if (!dispute) {
    return NextResponse.json({ error: 'Dispute not found' }, { status: 404 });
  }
  if (dispute.adminUnread) {
    dispute.adminUnread = false;
    await dispute.save();
  }
  return NextResponse.json({ success: true, dispute });
}

// Admin reply, with an optional status change (resolved/rejected) in the
// same request - same "reply and change status in one action" pattern
// as the ticket system.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await dbConnect();
  const admin = await verifyAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const { message, status } = await request.json();

  const dispute = await LogDispute.findById(id);
  if (!dispute) {
    return NextResponse.json({ error: 'Dispute not found' }, { status: 404 });
  }

  if (message?.trim()) {
    dispute.replies.push({ sender: 'admin', message: message.trim(), createdAt: new Date() } as any);
  }
  if (status && ['pending', 'resolved', 'rejected'].includes(status)) {
    dispute.status = status;
  }
  dispute.userUnread = true;
  await dispute.save();

  return NextResponse.json({ success: true, dispute });
}
