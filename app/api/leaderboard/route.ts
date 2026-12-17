import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Same spend definition as the loyalty tier system (lib/loyalty.ts) -
// actual product purchases, not wallet funding itself.
const PRODUCT_TYPES = ['account_purchase', 'smm', 'virtual_number'];

// Shows the first 3 characters of a name, then asterisks for the rest -
// enough to feel personal/recognizable to the person themselves and
// their friends, without publishing anyone's full name to every visitor.
function maskName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 3) return trimmed[0] + '*'.repeat(Math.max(trimmed.length - 1, 2));
  const visible = trimmed.slice(0, 3);
  const maskLength = Math.min(trimmed.length - 3, 5);
  return visible + '*'.repeat(Math.max(maskLength, 3));
}

export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) {
    return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });
  }

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const topSpenders = await Transaction.aggregate([
    { $match: { type: { $in: PRODUCT_TYPES }, status: 'success', createdAt: { $gte: startOfMonth } } },
    { $group: { _id: '$userId', totalSpent: { $sum: '$amount' }, transactionCount: { $sum: 1 } } },
    { $sort: { totalSpent: -1 } },
    { $limit: 10 },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    {
      $project: {
        _id: 0,
        name: '$user.name',
        totalSpent: 1,
        transactionCount: 1,
      },
    },
  ]);

  const ranked = topSpenders.map((row: any, i: number) => ({
    rank: i + 1,
    maskedName: maskName(row.name || 'User'),
    totalSpent: row.totalSpent,
    transactionCount: row.transactionCount,
  }));

  return NextResponse.json({
    success: true,
    monthLabel: startOfMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    leaderboard: ranked,
  });
}
