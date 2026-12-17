import { NextResponse } from 'next/server';
import { cancelAndRefundNumber } from '@/lib/numberRefund';
import dbConnect from '@/lib/mongodb';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';
import { sendWebhook } from '@/lib/sendWebhook';

export async function POST(request: Request) {
  await dbConnect();

  const userId = await getUserId(request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { activationId, auto } = await request.json();
  if (!activationId) {
    return NextResponse.json({ error: 'activationId required' }, { status: 400 });
  }

  const txn = await Transaction.findOne({
    userId,
    activationId: String(activationId),
    type: 'virtual_number',
    'metadata.provider': 'benotp',
  });

  if (!txn) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const result = await cancelAndRefundNumber(txn, { auto: !!auto });

  switch (result.outcome) {
    case 'refunded':
      sendWebhook(userId, 'number.cancelled', { activationId: String(activationId), refunded: result.refunded }).catch(() => {});
      return NextResponse.json({ success: true, refunded: result.refunded });
    case 'code_received':
      return NextResponse.json({ success: false, codeReceived: true, sms: result.code, error: 'A code already arrived for this number' });
    case 'already_cancelled':
      return NextResponse.json({ error: 'This number was already cancelled' }, { status: 400 });
    case 'busy':
      return NextResponse.json({ error: 'A cancel is already in progress for this number' }, { status: 409 });
    default:
      return NextResponse.json({ error: result.error }, { status: 400 });
  }
}
