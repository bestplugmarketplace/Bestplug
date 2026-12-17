import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import LogDispute from '@/models/LogDispute';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';

// Lets a customer report a bad log directly, with screenshots - the
// tracking/reporting layer HStora's API doesn't provide (confirmed no
// dispute-creation endpoint exists on their side). The actual resolution
// (refund, replacement, etc) still happens manually in the admin panel.
export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Please login' }, { status: 401 });

  const { transactionId, description, images } = await request.json();
  if (!transactionId || !description?.trim()) {
    return NextResponse.json({ error: 'transactionId and description are required' }, { status: 400 });
  }

  // Only the actual buyer of this transaction can report it, and only a
  // logs/accounts purchase makes sense here (not e.g. a wallet funding
  // transaction) - same ownership check pattern used elsewhere in the app.
  const txn = await Transaction.findOne({ _id: transactionId, userId });
  if (!txn) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  if (txn.type !== 'account_purchase') {
    return NextResponse.json({ error: 'This order type cannot be reported' }, { status: 400 });
  }

  // Same validation as ticket screenshot attachments - re-checked here
  // since a client-side size check can be bypassed. Capped at 4 images -
  // enough to show a real problem without turning this into a photo dump.
  const rawImages: string[] = Array.isArray(images) ? images.slice(0, 4) : [];
  const cleanImages: string[] = [];
  for (const img of rawImages) {
    const isImageDataUri = /^data:image\/(png|jpe?g|webp|gif);base64,/.test(img);
    const approxBytes = (img.length * 3) / 4;
    if (!isImageDataUri) {
      return NextResponse.json({ error: 'Each attachment must be an image' }, { status: 400 });
    }
    if (approxBytes > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Each attachment must be under 5MB' }, { status: 400 });
    }
    cleanImages.push(img);
  }

  const dispute = await LogDispute.create({
    userId,
    transactionId,
    productName: txn.description || 'Purchase',
    description: description.trim(),
    images: cleanImages,
  });

  return NextResponse.json({ success: true, disputeId: dispute._id });
}
