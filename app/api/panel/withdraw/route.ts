import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import Withdrawal from '@/models/Withdrawal';

export const dynamic = 'force-dynamic';

const MIN_WITHDRAWAL = 10000;

// Mirrors app/api/seller/withdraw/route.ts exactly, just against
// panelOwner.walletBalance instead of seller.walletBalance - the two
// earning types are kept in completely separate wallets, so withdrawal
// needs its own route rather than a shared one with a branch.
export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId);
  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
  if (user.suspended) {
    return NextResponse.json({ success: false, error: 'Your account is suspended. Contact support.' }, { status: 403 });
  }

  const { amount, bankName, accountNumber, accountName } = await request.json();
  const numericAmount = parseFloat(String(amount));

  if (isNaN(numericAmount) || numericAmount < MIN_WITHDRAWAL) {
    return NextResponse.json(
      { success: false, error: `Minimum withdrawal is ₦${MIN_WITHDRAWAL.toLocaleString()}.` },
      { status: 400 }
    );
  }
  if (!bankName?.trim() || !accountNumber?.trim() || !accountName?.trim()) {
    return NextResponse.json({ success: false, error: 'Bank name, account number, and account name are required.' }, { status: 400 });
  }

  const debited = await User.findOneAndUpdate(
    { _id: userId, 'panelOwner.walletBalance': { $gte: numericAmount } },
    { $inc: { 'panelOwner.walletBalance': -numericAmount } },
    { returnDocument: 'after' }
  );

  if (!debited) {
    return NextResponse.json(
      { success: false, error: 'Insufficient panel wallet balance for this withdrawal.' },
      { status: 400 }
    );
  }

  try {
    const withdrawal = await Withdrawal.create({
      userId,
      amount: numericAmount,
      source: 'panel',
      bankName: bankName.trim(),
      accountNumber: accountNumber.trim(),
      accountName: accountName.trim(),
      status: 'pending',
    });

    await Transaction.create({
      userId,
      type: 'panel_withdrawal',
      description: `Panel withdrawal request - ₦${numericAmount.toLocaleString()} to ${bankName.trim()} (${accountNumber.trim()})`,
      amount: numericAmount,
      status: 'success',
      reference: `panel-withdrawal-${withdrawal._id}`,
    });

    return NextResponse.json({ success: true, withdrawal, newPanelBalance: debited.panelOwner?.walletBalance ?? 0 });
  } catch (err: any) {
    console.error('Panel withdrawal request error, refunding escrow:', err.message);
    await User.findByIdAndUpdate(userId, { $inc: { 'panelOwner.walletBalance': numericAmount } });
    return NextResponse.json({ success: false, error: 'Something went wrong - your balance was restored. Please try again.' }, { status: 500 });
  }
}
