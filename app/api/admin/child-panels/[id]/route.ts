import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const { id } = await params;
  const { action, rejectionReason } = await request.json();

  if (action === 'gateway_on' || action === 'gateway_off') {
    const owner = await User.findOne({ _id: id, 'panelOwner.status': 'approved' }).select('panelOwner.gateway panelOwner.displayName');
    if (!owner) return NextResponse.json({ success: false, error: 'Active panel not found' }, { status: 404 });
    if (action === 'gateway_on' && !owner.panelOwner?.gateway?.publicKey) {
      return NextResponse.json({ success: false, error: 'This reseller has not connected Paystack yet.' }, { status: 400 });
    }
    await User.updateOne({ _id: id }, { $set: { 'panelOwner.gateway.enabled': action === 'gateway_on' } });
    return NextResponse.json({ success: true, gatewayEnabled: action === 'gateway_on' });
  }

  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ success: false, error: 'action must be "approve" or "reject"' }, { status: 400 });
  }

  const user = await User.findOne({ _id: id, 'panelOwner.slug': { $exists: true, $ne: null } });
  if (!user) return NextResponse.json({ success: false, error: 'Panel application not found' }, { status: 404 });
  if (user.panelOwner!.status !== 'pending') {
    return NextResponse.json({ success: false, error: 'This application has already been reviewed' }, { status: 400 });
  }

  if (action === 'approve') {
    user.panelOwner!.status = 'approved';
    user.panelOwner!.enabled = true;
  } else {
    user.panelOwner!.status = 'rejected';
    user.panelOwner!.rejectionReason = rejectionReason || '';
  }
  await user.save();

  return NextResponse.json({ success: true, panelOwner: user.panelOwner });
}
