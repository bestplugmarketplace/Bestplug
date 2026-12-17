import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import Transaction from '@/models/Transaction';
import StoreReview from '@/models/StoreReview';
import { sendTelegramMessage } from '@/lib/telegram';
import { runAfterResponse } from '@/lib/background';

export const dynamic = 'force-dynamic';

// Only real buyers can rate the store: at least one successful purchase.
const PURCHASE_TYPES = [
  'account_purchase', 'number_purchase', 'virtual_number', 'smm', 'account',
  'catalog', 'premium_order',
];

async function hasPurchased(userId: string) {
  return !!(await Transaction.exists({ userId, status: 'success', type: { $in: PURCHASE_TYPES } }));
}

export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await dbConnect();
  const [eligible, review] = await Promise.all([
    hasPurchased(userId),
    StoreReview.findOne({ userId }).select('rating comment').lean<any>(),
  ]);
  return NextResponse.json({
    success: true,
    eligible,
    review: review ? { rating: review.rating, comment: review.comment } : null,
  });
}

export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const rating = Number(body.rating);
  const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 500) : '';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: 'Pick a rating from 1 to 5 stars' }, { status: 400 });
  }

  await dbConnect();
  if (!(await hasPurchased(userId))) {
    return NextResponse.json({ error: 'You can rate us after your first successful order' }, { status: 403 });
  }

  await StoreReview.findOneAndUpdate(
    { userId },
    { $set: { rating, comment } },
    { upsert: true, setDefaultsOnInsert: true }
  );

  const safe = comment.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  runAfterResponse(() =>
    sendTelegramMessage(`⭐ <b>New store rating: ${rating}/5</b>${safe ? `\n${safe}` : '\n(no comment)'}`)
  );

  return NextResponse.json({ success: true });
}
