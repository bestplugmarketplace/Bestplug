import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import Wishlist from '@/models/Wishlist';

export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const wishlist = await Wishlist.findOne({ userId });
  return NextResponse.json({ success: true, items: wishlist?.items || [] });
}

export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const { productId, type, name, category, price } = await request.json();
  if (!productId || !type || !name) {
    return NextResponse.json({ success: false, error: 'productId, type, and name are required' }, { status: 400 });
  }
  if (!['account', 'catalog', 'smm'].includes(type)) {
    return NextResponse.json({ success: false, error: 'Invalid type' }, { status: 400 });
  }

  let wishlist = await Wishlist.findOne({ userId });
  if (!wishlist) {
    wishlist = await Wishlist.create({ userId, items: [] });
  }

  // Idempotent - clicking an already-favorited heart from a stale UI
  // state won't create a duplicate entry.
  const alreadySaved = wishlist.items.some((i) => i.productId === productId && i.type === type);
  if (!alreadySaved) {
    wishlist.items.push({ productId, type, name, category, price, addedAt: new Date() });
    await wishlist.save();
  }

  return NextResponse.json({ success: true, items: wishlist.items });
}

export async function DELETE(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const { productId, type } = await request.json();
  if (!productId || !type) {
    return NextResponse.json({ success: false, error: 'productId and type are required' }, { status: 400 });
  }

  const wishlist = await Wishlist.findOneAndUpdate(
    { userId },
    { $pull: { items: { productId, type } } },
    { new: true }
  );

  return NextResponse.json({ success: true, items: wishlist?.items || [] });
}
