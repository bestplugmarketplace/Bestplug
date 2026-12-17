import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  // Explicit allow-list instead of { $ne: 'none' } - MongoDB's $ne also
  // matches documents where the field is entirely ABSENT (true for the
  // vast majority of users, who've never touched the panel feature at
  // all), so the old query was pulling in random regular users with no
  // panelOwner object whatsoever - the frontend then crashed trying to
  // read .customDomain off undefined.
  const requests = await User.find({
    'panelOwner.customDomainStatus': { $in: ['requested', 'quoted', 'paid', 'connected', 'rejected'] },
  })
    .select('name email panelOwner')
    .sort({ updatedAt: -1 })
    .lean();

  return NextResponse.json({ success: true, requests });
}
