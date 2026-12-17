import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import PushSubscription from '@/models/PushSubscription';
import { getUserId } from '@/lib/auth';

export async function POST(request: Request) {
  await dbConnect();

  const userId = await getUserId(request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { subscription } = await request.json();
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 });
  }

  // Upsert on endpoint: a browser re-subscribing (e.g. after clearing site
  // data) reuses the same endpoint often enough that this avoids dupes,
  // and it also lets a subscription "move" to a different account if the
  // same browser logs in as someone else later.
  await PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      userId,
      endpoint: subscription.endpoint,
      keys: subscription.keys,
      userAgent: request.headers.get('user-agent') || undefined,
    },
    { upsert: true }
  );

  return NextResponse.json({ success: true });
}
