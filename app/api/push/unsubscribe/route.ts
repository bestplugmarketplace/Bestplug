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

  const { endpoint } = await request.json();
  if (!endpoint) {
    return NextResponse.json({ error: 'endpoint is required' }, { status: 400 });
  }

  await PushSubscription.deleteOne({ userId, endpoint });

  return NextResponse.json({ success: true });
}
