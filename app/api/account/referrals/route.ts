import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';

const WINDOW_DAYS = 60;

// "jo***@gmail.com" - friends' emails are never shown in full.
function mask(email: string) {
  const [u, d] = String(email || '').split('@');
  if (!d) return '***';
  return `${u.slice(0, 2)}${'*'.repeat(Math.max(3, u.length - 2))}@${d}`;
}

export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const user = await User.findById(userId).select('referralCode');
  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });

  const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const [referredCount, activeCount, totals, perFriend, friends] = await Promise.all([
    User.countDocuments({ referredBy: userId }),
    User.countDocuments({ referredBy: userId, createdAt: { $gte: since } }),
    Transaction.aggregate([
      { $match: { userId: user._id, type: { $in: ['referral_bonus', 'referral_commission'] }, status: 'success' } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Transaction.aggregate([
      { $match: { userId: user._id, type: 'referral_commission', status: 'success', 'metadata.buyerId': { $exists: true } } },
      { $group: { _id: '$metadata.buyerId', earned: { $sum: '$amount' } } },
    ]),
    User.find({ referredBy: userId }).sort({ createdAt: -1 }).limit(50).select('email createdAt').lean<any[]>(),
  ]);
  const earnedBy = new Map(perFriend.map((r: any) => [String(r._id), r.earned]));

  return NextResponse.json({
    success: true,
    referralCode: user.referralCode,
    referredCount,
    activeCount,
    commissionCount: totals[0]?.count || 0,
    totalEarned: totals[0]?.total || 0,
    friends: friends.map((f) => ({
      email: mask(f.email),
      joinedAt: f.createdAt,
      active: new Date(f.createdAt) >= since,
      earned: earnedBy.get(String(f._id)) || 0,
    })),
  });
}
