import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import PremiumProduct from '@/models/PremiumProduct';
import { cleanProduct } from '@/lib/premiumAdmin';
import { removeRetiredProducts } from '@/lib/premium';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  await dbConnect();
  await removeRetiredProducts();
  const products = await PremiumProduct.find({}).sort({ sort: 1, app: 1 }).lean();
  return NextResponse.json({ success: true, products });
}

export async function POST(request: Request) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const c = cleanProduct(await request.json().catch(() => ({})), true);
  if (!c.ok) return NextResponse.json({ success: false, error: c.error }, { status: 400 });
  await dbConnect();
  try {
    const product = await PremiumProduct.create(c.data);
    return NextResponse.json({ success: true, product });
  } catch (e: any) {
    if (e?.code === 11000) return NextResponse.json({ success: false, error: 'A product with that name already exists' }, { status: 400 });
    throw e;
  }
}
