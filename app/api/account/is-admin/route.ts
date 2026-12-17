import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

// Lets the frontend decide whether to show an "Admin Panel" link,
// without ever exposing ADMIN_EMAIL itself to the client - only the
// boolean result of the same check /lib/adminAuth.ts already does
// server-side for every actual admin route.
export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ isAdmin: false });

  const user = await User.findById(userId).select('email');
  return NextResponse.json({ isAdmin: !!user && user.email === process.env.ADMIN_EMAIL });
}
