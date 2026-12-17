import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Ticket from '@/models/Ticket';
import { getUserId } from '@/lib/auth';
import { sendTelegramMessage } from '@/lib/telegram';

export const dynamic = 'force-dynamic';

// View a single ticket - only the owning user can see it.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const ticket = await Ticket.findOne({ _id: id, userId });
  if (!ticket) {
    return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
  }
    if (ticket.userUnread) {
      ticket.userUnread = false;
      await ticket.save();
    }
  return NextResponse.json({ success: true, ticket });
}

// User replies to their own ticket. Re-opening semantics: a user reply on
// a closed ticket reopens it as "pending" (needs admin attention again),
// same pattern as most helpdesk tools.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const { message, attachmentUrl } = await request.json();
  if (!message?.trim()) {
    return NextResponse.json({ error: 'Message is required' }, { status: 400 });
  }

  // Same validation as ticket creation (app/api/support/tickets/route.ts) -
  // client-side checks can be bypassed, so type/size are re-checked here.
  let cleanAttachment: string | undefined;
  if (attachmentUrl) {
    const isImageDataUri = /^data:image\/(png|jpe?g|webp|gif);base64,/.test(attachmentUrl);
    const approxBytes = (attachmentUrl.length * 3) / 4;
    if (!isImageDataUri) {
      return NextResponse.json({ error: 'Attachment must be an image' }, { status: 400 });
    }
    if (approxBytes > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Attachment must be under 5MB' }, { status: 400 });
    }
    cleanAttachment = attachmentUrl;
  }

  const ticket = await Ticket.findOne({ _id: id, userId });
  if (!ticket) {
    return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
  }

  ticket.messages.push({
    sender: 'user',
    message: message.trim(),
    attachmentUrl: cleanAttachment,
    createdAt: new Date(),
  });
  ticket.status = 'pending';
  await ticket.save();

  // This was previously missing entirely - a customer replying to an
  // existing ticket never notified the admin at all, only brand-new
  // tickets did.
  runAfterResponse(() => sendTelegramMessage(
    `💬 <b>New reply on ticket</b>\n<b>Subject:</b> ${ticket.subject}\n<b>Message:</b> ${message.trim().slice(0, 300)}${cleanAttachment ? '\n📎 Screenshot attached (view in admin panel)' : ''}\n\n<i>Reply directly to this message to answer the customer.</i>\nTicket ID: ${ticket._id}`
  ));

  return NextResponse.json({ success: true, ticket });
}
