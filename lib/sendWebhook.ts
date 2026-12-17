import crypto from 'crypto';
import User from '@/models/User';

export type WebhookEvent =
  | 'number.purchased'
  | 'number.sms_received'
  | 'number.cancelled'
  | 'smm.order_placed'
  | 'account.purchased';

// Best-effort, fire-and-forget, exactly like sendPushToUser - a webhook
// failure (dead URL, receiver down, timeout) must never break the actual
// business action that triggered it. Every payload is HMAC-SHA256 signed
// with the reseller's own webhookSecret so their receiving server can
// verify it genuinely came from us, not a spoofed request.
export async function sendWebhook(userId: string, event: WebhookEvent, data: Record<string, any>) {
  try {
    const user = await User.findById(userId).select('webhookUrl webhookSecret');
    if (!user?.webhookUrl) return;

    const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
    const signature = user.webhookSecret
      ? crypto.createHmac('sha256', user.webhookSecret).update(payload).digest('hex')
      : '';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      await fetch(user.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bestplug-Signature': signature,
          'X-Bestplug-Event': event,
        },
        body: payload,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err: any) {
    console.error(`Webhook delivery failed for user ${userId}, event ${event}:`, err.message);
  }
}
