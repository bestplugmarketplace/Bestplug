import { NextResponse } from 'next/server';
import { boostproviderRequest } from '@/lib/boostprovider';
import dbConnect from '@/lib/mongodb';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';
import { applySmmStatus } from '@/lib/smmSync';

export const dynamic = 'force-dynamic';

// On-demand order progress from the provider - what was actually
// missing before: a Transaction's own status just means "the order was
// successfully PLACED," never "how far delivery has actually gotten."
// Checked on request rather than polled/pushed, since JAP has no
// webhook of its own to notify us of changes - the customer (or their
// own webhook-configured server) checks whenever they want an update.
export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const transactionId = new URL(request.url).searchParams.get('transactionId');
  if (!transactionId) {
    return NextResponse.json({ success: false, error: 'transactionId is required' }, { status: 400 });
  }

  // Ownership check, same pattern as every other order-status lookup in
  // this app - a raw order id alone proves nothing.
  const txn = await Transaction.findOne({ _id: transactionId, userId, type: 'smm' });
  if (!txn || !txn.activationId) return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });

  try {
    const result = await boostproviderRequest('status', { order: txn.activationId });
    // Same rules as the 30-minute sync: a cancelled/partial order is
    // refunded the moment anyone looks at it.
    const outcome = await applySmmStatus(txn.toObject(), result).catch(() => 'unchanged');
    return NextResponse.json({
      success: true,
      status: result.status,
      startCount: result.start_count ?? null,
      remains: result.remains ?? null,
      charge: result.charge ?? null,
      refunded: outcome === 'refunded' || outcome === 'partial',
    });
  } catch (err: any) {
    console.error('Upstream provider error:', err.message || err);
    return NextResponse.json({ success: false, error: 'Could not check status' }, { status: 400 });
  }
}
