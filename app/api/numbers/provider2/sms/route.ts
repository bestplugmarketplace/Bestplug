import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import { checkSms } from '@/lib/tigerSms';
import dbConnect from '@/lib/mongodb';
import Transaction from '@/models/Transaction';
import { getUserId } from '@/lib/auth';
import { sendPushToUser } from '@/lib/webPush';
import { sendWebhook } from '@/lib/sendWebhook';
import { postReceipt } from '@/lib/receipts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    await dbConnect();

    // This endpoint returns another party's SMS verification code, so it
    // must be authenticated and scoped to the caller. Previously this had
    // neither: anyone with any activation id (they look like small,
    // easily-guessable/sequential integers) could read any user's OTP
    // codes, which is a direct account-takeover vector for whatever
    // service that number was used to verify.
    const userId = await getUserId(req);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const activationId = new URL(req.url).searchParams.get('id');
    
    if (!activationId) {
      return NextResponse.json(
        { success: false, error: 'Activation ID required' },
        { status: 400 }
      );
    }

    // Provider 2 isn't configured here - answer quietly instead of throwing
    // (and logging) on every poll.
    if (!process.env.TIGER_SMS_API_KEY) {
      return NextResponse.json(
        { success: false, error: 'This provider is currently unavailable' },
        { status: 503 }
      );
    }

    const owns = await Transaction.findOne({ userId, activationId });
    if (!owns) {
      return NextResponse.json(
        { success: false, error: 'Not found' },
        { status: 404 }
      );
    }

    const result = await checkSms(activationId);

    // Only push the very first time we see a code for this activation -
    // the client polls every few seconds, so without this flag every poll
    // after completion would fire another notification.
    const firstSeen =
      result.status === 'completed' &&
      result.sms &&
      !owns.metadata?.smsNotified &&
      (await Transaction.updateOne({ _id: owns._id, 'metadata.smsNotified': { $ne: true } }, { $set: { 'metadata.smsNotified': true } })).modifiedCount === 1;
    if (firstSeen) {
      const dm = String(owns.description || '').match(/:\s*(\+?\d{6,})\s*\(([^)]+)\)/) || [];
      runAfterResponse(
        () => postReceipt(userId, 'OTP/SMS', 'Your OTP has been received successfully.', [
          ['Service', dm[2]],
          ['Number', dm[1]],
          ['Order', activationId],
          ['OTP Code', result.sms],
        ]),
        () => sendPushToUser(userId, {
          title: 'SMS code received',
          body: `Your code: ${result.sms}`,
          url: '/numbers',
          tag: `sms-${activationId}`,
        }),
        () => sendWebhook(userId, 'number.sms_received', { activationId, sms: result.sms })
      );
    }

    return NextResponse.json({
      success: true,
      status: result.status,
      sms: result.sms,
      statusCode: result.statusCode
    });
  } catch (e: any) {
    console.error('Check SMS error:', e);
    return NextResponse.json(
      { success: false, error: 'Failed to check SMS' },
      { status: 500 }
    );
  }
}
