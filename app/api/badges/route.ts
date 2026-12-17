import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import { getBadgeProgress } from '@/lib/badges';

export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  const badges = await getBadgeProgress(userId);
  const earnedCount = badges.filter((b) => b.earned).length;

  return NextResponse.json({ success: true, badges, earnedCount, totalCount: badges.length });
}
