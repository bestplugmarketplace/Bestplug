import { NextResponse } from 'next/server';
import crypto from 'crypto';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId).select('webhookUrl webhookSecret');
  return NextResponse.json({
    success: true,
    webhookUrl: user?.webhookUrl || '',
    hasSecret: !!user?.webhookSecret,
  });
}

export async function PATCH(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { webhookUrl, regenerateSecret } = await request.json();
  const updates: Record<string, any> = {};

  if (webhookUrl !== undefined) {
    if (webhookUrl && !/^https:\/\/.+/.test(webhookUrl)) {
      return NextResponse.json({ success: false, error: 'Webhook URL must start with https://' }, { status: 400 });
    }
    updates.webhookUrl = webhookUrl;
  }

  let newSecret: string | null = null;
  if (regenerateSecret) {
    newSecret = crypto.randomBytes(24).toString('hex');
    updates.webhookSecret = newSecret;
  }

  const user = await User.findByIdAndUpdate(userId, updates, { returnDocument: 'after' }).select('webhookUrl webhookSecret');

  return NextResponse.json({
    success: true,
    webhookUrl: user?.webhookUrl || '',
    // The secret itself is only ever returned right after generating it -
    // same one-time-reveal pattern as an API key, never sent back on a
    // plain GET afterward.
    webhookSecret: newSecret,
  });
}
