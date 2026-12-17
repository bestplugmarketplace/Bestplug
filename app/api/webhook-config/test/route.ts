import { NextResponse } from 'next/server';
import crypto from 'crypto';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

// Deliberately does NOT reuse lib/sendWebhook.ts - that helper swallows
// every failure by design (a webhook must never break a real purchase),
// which is exactly the wrong behavior for a "test my webhook" button,
// where the whole point is telling the user whether it actually worked.
export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId).select('webhookUrl webhookSecret');
  if (!user?.webhookUrl) {
    return NextResponse.json({ success: false, error: 'No webhook URL configured yet.' }, { status: 400 });
  }

  const payload = JSON.stringify({
    event: 'number.purchased',
    data: { orderId: 'test-123', phoneNumber: '+10000000000', service: 'Test Service', price: 0, test: true },
    timestamp: new Date().toISOString(),
  });
  const signature = user.webhookSecret
    ? crypto.createHmac('sha256', user.webhookSecret).update(payload).digest('hex')
    : '';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(user.webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bestplug-Signature': signature,
        'X-Bestplug-Event': 'number.purchased',
      },
      body: payload,
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json({ success: false, error: `Your server responded with status ${res.status}` }, { status: 400 });
    }
    return NextResponse.json({ success: true, message: `Delivered - your server responded with status ${res.status}.` });
  } catch (err: any) {
    clearTimeout(timeout);
    return NextResponse.json({ success: false, error: `Delivery failed: ${err.message}` }, { status: 400 });
  }
}
