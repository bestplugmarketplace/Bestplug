import dbConnect from './mongodb';
import Ticket from '@/models/Ticket';
import User from '@/models/User';

// Automatic receipts: every order update is posted as a "Support Team"
// message in one "Order updates" thread per customer, on the Support page.
// Always call through runAfterResponse - it must never slow an order down.

export type ReceiptCategory = 'OTP/SMS' | 'Numbers' | 'Boosting' | 'Logs' | 'Premium & Coins' | 'Refund';

const KEEP = 300; // newest messages kept in the thread

export async function postReceipt(userId: string, category: ReceiptCategory, intro: string, rows: [string, string | number | null | undefined][], outro?: string) {
  try {
    await dbConnect();
    const user = await User.findById(userId).select('name').lean<{ name?: string }>();
    const first = String(user?.name || '').trim().split(/\s+/)[0] || 'there';
    const lines = rows.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}: ${v}`);
    const message = [
      `Hi ${first},`,
      '',
      intro,
      '',
      ...lines,
      `Time: ${new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', hour12: false })}`,
      '',
      outro || 'If you did not make this request, please contact support.',
      '',
      '- Support Team',
    ].join('\n');

    await Ticket.findOneAndUpdate(
      { userId, kind: 'receipts' },
      {
        $push: { messages: { $each: [{ sender: 'admin', message, category }], $slice: -KEEP } },
        $set: { userUnread: true, status: 'open' },
        $setOnInsert: { subject: '📬 Order updates', adminUnread: false },
      },
      { upsert: true },
    );
  } catch (e) {
    console.error('Receipt post failed:', e instanceof Error ? e.message : e);
  }
}

export const naira = (n: number) => `₦${Number(n).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
