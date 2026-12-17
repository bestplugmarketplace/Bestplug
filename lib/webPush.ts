import webpush from 'web-push';
import dbConnect from './mongodb';
import PushSubscription from '@/models/PushSubscription';

let configured = false;
function ensureConfigured() {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    throw new Error('VAPID keys not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)');
  }
  webpush.setVapidDetails('mailto:support@bestplugmarketplace.com', publicKey, privateKey);
  configured = true;
}

interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

// Sends a push to every device a single user has subscribed on. Failures
// on individual subscriptions never throw - a dead/expired subscription
// (410 Gone, 404) is quietly removed so the list self-cleans, and any
// other per-subscription error is logged but doesn't block the rest.
// Callers should never let a push failure break the actual business
// action (order/SMS/reply) that triggered it - this is always best-effort.
export async function sendPushToUser(userId: string, payload: PushPayload) {
  try {
    ensureConfigured();
  } catch (e: any) {
    console.error('Push not configured, skipping:', e.message);
    return;
  }

  await dbConnect();
  const subs = await PushSubscription.find({ userId }).lean();
  if (subs.length === 0) return;

  await Promise.all(
    subs.map(async (sub: any) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          JSON.stringify(payload)
        );
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await PushSubscription.deleteOne({ _id: sub._id });
        } else {
          console.error('Push send failed:', err?.message || err);
        }
      }
    })
  );
}

// Broadcasts to every subscribed user - used for site-wide announcements.
// Same best-effort/self-cleaning behaviour as sendPushToUser.
export async function sendPushToAll(payload: PushPayload) {
  try {
    ensureConfigured();
  } catch (e: any) {
    console.error('Push not configured, skipping:', e.message);
    return;
  }

  await dbConnect();
  const subs = await PushSubscription.find({}).lean();
  if (subs.length === 0) return;

  await Promise.all(
    subs.map(async (sub: any) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          JSON.stringify(payload)
        );
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await PushSubscription.deleteOne({ _id: sub._id });
        } else {
          console.error('Push broadcast failed for one subscriber:', err?.message || err);
        }
      }
    })
  );
}
