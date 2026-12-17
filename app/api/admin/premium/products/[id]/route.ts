import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import PremiumProduct from '@/models/PremiumProduct';
import { cleanProduct } from '@/lib/premiumAdmin';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return NextResponse.json({ success: false, error: 'Bad id' }, { status: 400 });
  const c = cleanProduct(await request.json().catch(() => ({})), false);
  if (!c.ok) return NextResponse.json({ success: false, error: c.error }, { status: 400 });
  await dbConnect();
  const product = await PremiumProduct.findByIdAndUpdate(id, { $set: c.data }, { returnDocument: 'after', runValidators: true });
  if (!product) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
  return NextResponse.json({ success: true, product });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return NextResponse.json({ success: false, error: 'Bad id' }, { status: 400 });
  await dbConnect();
  await PremiumProduct.deleteOne({ _id: id });
  return NextResponse.json({ success: true });
}
