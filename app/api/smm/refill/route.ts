import { NextResponse } from 'next/server';
import { boostproviderRequest } from '@/lib/boostprovider';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import Transaction from '@/models/Transaction';

export const dynamic = 'force-dynamic';

// Requests a refill from boostprovider for a past SMM order - boostprovider
// itself decides whether the order is actually eligible (service supports
// refill AND it's within whatever window they allow), we just relay their
// answer rather than trying to duplicate that logic ourselves.
export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const { transactionId } = await request.json();
  if (!transactionId) return NextResponse.json({ success: false, error: 'transactionId is required' }, { status: 400 });

  // Ownership check - a customer can only request a refill on their OWN
  // order, proven by the Transaction record, not just a raw provider order id.
  const txn = await Transaction.findOne({ _id: transactionId, userId, type: 'smm' });
  if (!txn || !txn.activationId) {
    return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
  }

  if (txn.metadata?.refillRequestId) {
    return NextResponse.json({ success: false, error: 'A refill has already been requested for this order.' }, { status: 400 });
  }

  try {
    const result = await boostproviderRequest('refill', { order: txn.activationId });
    txn.metadata = { ...txn.metadata, refillRequestId: result.refill, refillRequestedAt: new Date().toISOString() };
    await txn.save();
    return NextResponse.json({ success: true, refillId: result.refill });
  } catch (err: any) {
    console.error('Upstream provider error:', err.message || err);
    return NextResponse.json({ success: false, error: 'Refill request failed' }, { status: 400 });
  }
}
