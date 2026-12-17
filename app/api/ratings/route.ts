import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import ProductRating from '@/models/ProductRating';
import Transaction from '@/models/Transaction';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

const ID_RE = /^[A-Za-z0-9_]{3,40}$/;

async function hasBought(userId: string, productId: string) {
  return !!(await Transaction.exists({ userId, type: 'account_purchase', status: 'success', 'metadata.productId': productId }));
}

// GET ?productId= -> average, count, latest reviews, and whether you can rate.
export async function GET(request: Request) {
  const productId = new URL(request.url).searchParams.get('productId') || '';
  if (!ID_RE.test(productId)) return NextResponse.json({ success: false, error: 'Bad product' }, { status: 400 });
  await dbConnect();
  const userId = await getUserId(request);
  const [agg, latest, mine, bought] = await Promise.all([
    ProductRating.aggregate([{ $match: { productId } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
    ProductRating.find({ productId }).sort({ updatedAt: -1 }).limit(10).select('displayName rating comment updatedAt').lean(),
    userId ? ProductRating.findOne({ productId, userId }).select('rating comment').lean() : null,
    userId ? hasBought(userId, productId) : false,
  ]);
  return NextResponse.json({
    success: true,
    average: agg[0] ? Math.round(agg[0].avg * 10) / 10 : 0,
    count: agg[0]?.count || 0,
    reviews: latest,
    mine,
    canRate: !!bought,
  });
}

// POST { productId, rating 1-5, comment? } - verified buyers only.
export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const productId = String(body.productId || '');
  const rating = Math.round(Number(body.rating));
  const comment = String(body.comment || '').trim().slice(0, 500);
  if (!ID_RE.test(productId)) return NextResponse.json({ success: false, error: 'Bad product' }, { status: 400 });
  if (!(rating >= 1 && rating <= 5)) return NextResponse.json({ success: false, error: 'Choose 1 to 5 stars' }, { status: 400 });
  await dbConnect();
  if (!(await hasBought(userId, productId))) {
    return NextResponse.json({ success: false, error: 'Only customers who bought this product can rate it' }, { status: 403 });
  }
  const user = await User.findById(userId).select('name').lean<any>();
  const first = String(user?.name || 'Customer').trim().split(/\s+/)[0] || 'Customer';
  const displayName = first.length > 2 ? `${first.slice(0, 2)}${'*'.repeat(Math.min(first.length - 2, 5))}` : first;
  await ProductRating.updateOne(
    { productId, userId: new mongoose.Types.ObjectId(userId) },
    { $set: { rating, comment, displayName } },
    { upsert: true },
  );
  return NextResponse.json({ success: true });
}
