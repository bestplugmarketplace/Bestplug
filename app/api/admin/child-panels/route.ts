import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  // $exists + $ne, not just $ne alone - MongoDB's $ne on its own also
  // matches documents where the field is entirely ABSENT (true for
  // every user who's never touched Child Panel at all), which crashed
  // this page's own filter() call on p.panelOwner.status before
  // rendering even started. Same bug class just fixed on the domain-
  // requests queue - see that file's comment for the full explanation.
  const panels = await User.find({ 'panelOwner.slug': { $exists: true, $ne: null } })
    .select('name email panelOwner createdAt')
    .sort({ createdAt: -1 })
    .lean();

  return NextResponse.json({ success: true, panels });
}
