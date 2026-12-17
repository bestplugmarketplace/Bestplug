import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

// Sets (or clears, if blank) a specific customer's personal discount
// percentage on SMM/account boosting orders - a manually-assigned perk
// for individual VIP/loyal customers, separate from and stacking with
// the automatic loyalty tier discount. Read by lib/personalDiscount.ts
// at every SMM order point.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const { id } = await params;
  const { discountPercent } = await request.json();

  const numericDiscount = discountPercent === null || discountPercent === undefined || discountPercent === ''
    ? null
    : parseFloat(String(discountPercent));
  if (numericDiscount !== null && (isNaN(numericDiscount) || numericDiscount <= 0 || numericDiscount > 100)) {
    return NextResponse.json({ success: false, error: 'Enter a number between 1 and 100, or leave blank to remove the discount' }, { status: 400 });
  }

  const user = await User.findByIdAndUpdate(
    id,
    numericDiscount === null ? { $unset: { personalDiscountPercent: '' } } : { $set: { personalDiscountPercent: numericDiscount } },
    { returnDocument: 'after' }
  );

  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });

  return NextResponse.json({ success: true, personalDiscountPercent: user.personalDiscountPercent ?? null });
}
