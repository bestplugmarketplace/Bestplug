import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';
import Transaction from '@/models/Transaction';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId);
  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
  if (user.suspended) {
    return NextResponse.json({ success: false, error: 'Your account is suspended. Contact support.' }, { status: 403 });
  }
  if (!user.panelOwner || user.panelOwner.customDomainStatus !== 'quoted' || !user.panelOwner.customDomainFee) {
    return NextResponse.json({ success: false, error: 'No quoted domain fee to pay.' }, { status: 400 });
  }

  const fee = user.panelOwner.customDomainFee;

  // Atomic debit from the SHOPPING wallet - same $gte-guarded pattern as
  // every other wallet debit in this app. This fee is a service charge,
  // not a panel sale, so it comes from their regular wallet, not the
  // panel earnings wallet.
  const debited = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: fee } },
    { $inc: { walletBalance: -fee }, $set: { 'panelOwner.customDomainStatus': 'paid' } },
    { returnDocument: 'after' }
  );

  if (!debited) {
    return NextResponse.json({ success: false, error: `Insufficient wallet balance. Fee is ₦${fee.toLocaleString()}.` }, { status: 400 });
  }

  try {
    await Transaction.create({
      userId,
      type: 'custom_domain_fee',
      description: `Custom domain setup fee - ${user.panelOwner.customDomain}`,
      amount: fee,
      status: 'success',
      reference: `custom-domain-${userId}-${Date.now()}`,
    });
  } catch (err: any) {
    console.error('Failed to record custom_domain_fee transaction:', err.message);
  }

  return NextResponse.json({ success: true, newBalance: debited.walletBalance });
}
