import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import Withdrawal from '@/models/Withdrawal';
import { sendWithdrawalProcessedEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';

// The money was already escrowed OUT of the seller's wallet the moment
// they requested it (see app/api/seller/withdraw/route.ts) - approving
// here does NOT move any money, it just marks the record "paid" as
// confirmation that YOU sent it manually via bank transfer. Rejecting
// DOES move money - it refunds the escrowed amount back.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const { id } = await params;
  const { action, rejectionReason } = await request.json();

  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ success: false, error: 'action must be "approve" or "reject"' }, { status: 400 });
  }

  const withdrawal = await Withdrawal.findById(id);
  if (!withdrawal) return NextResponse.json({ success: false, error: 'Withdrawal not found' }, { status: 404 });
  if (withdrawal.status !== 'pending') {
    return NextResponse.json({ success: false, error: 'This withdrawal has already been reviewed' }, { status: 400 });
  }

  if (action === 'approve') {
    withdrawal.status = 'paid';
    withdrawal.reviewedBy = admin._id;
    withdrawal.reviewedAt = new Date();
    await withdrawal.save();

    const seller = await User.findById(withdrawal.userId).select('email');
    if (seller?.email) {
      runAfterResponse(() => sendWithdrawalProcessedEmail({ to: seller.email, amount: withdrawal.amount, paid: true }));
    }

    return NextResponse.json({ success: true, withdrawal });
  }

  // Reject - refund the escrowed amount back to whichever wallet it
  // actually came out of. Getting this wrong doesn't lose money, but it
  // lands in the wrong bucket - a panel owner's rejected withdrawal must
  // never silently refund into their SELLER wallet instead of their
  // panel wallet.
  const isPanel = withdrawal.source === 'panel';
  const walletField = isPanel ? 'panelOwner.walletBalance' : 'seller.walletBalance';
  const refundType = isPanel ? 'panel_withdrawal_refund' : 'seller_withdrawal_refund';
  const walletLabel = isPanel ? 'panel wallet' : 'seller wallet';

  await User.findByIdAndUpdate(withdrawal.userId, { $inc: { [walletField]: withdrawal.amount } });
  await Transaction.create({
    userId: withdrawal.userId,
    type: refundType,
    description: `Withdrawal request rejected - ₦${withdrawal.amount.toLocaleString()} refunded to ${walletLabel}`,
    amount: withdrawal.amount,
    status: 'success',
    reference: `${isPanel ? 'panel' : 'seller'}-withdrawal-${withdrawal._id}-refund`,
  });

  withdrawal.status = 'rejected';
  withdrawal.reviewedBy = admin._id;
  withdrawal.reviewedAt = new Date();
  withdrawal.rejectionReason = rejectionReason || '';
  await withdrawal.save();

  const seller = await User.findById(withdrawal.userId).select('email');
  if (seller?.email) {
    runAfterResponse(() => sendWithdrawalProcessedEmail({
      to: seller.email,
      amount: withdrawal.amount,
      paid: false,
      rejectionReason: withdrawal.rejectionReason,
    }));
  }

  return NextResponse.json({ success: true, withdrawal });
}
