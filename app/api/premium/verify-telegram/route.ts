import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

// Checks a public Telegram username exists by reading its public t.me
// page, and returns the display name so the customer can confirm.
export async function GET(request: Request) {
  const limit = await checkRateLimit(`tg-verify:${getClientIp(request)}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ success: false, error: 'Too many checks - try again shortly.' }, { status: 429 });
  const raw = String(new URL(request.url).searchParams.get('username') || '').trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//i, '');
  if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(raw)) {
    return NextResponse.json({ success: false, error: 'Usernames are 5-32 letters, numbers or _ and start with a letter.' }, { status: 400 });
  }
  try {
    const res = await fetch(`https://t.me/${raw}`, { cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0' } });
    const html = await res.text();
    const title = (html.match(/<div class="tgme_page_title"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/) || [])[1];
    const isChannel = /tgme_page_extra[^>]*>[^<]*(subscribers|members)/i.test(html);
    if (!title) return NextResponse.json({ success: false, error: 'No public Telegram account with that username.' }, { status: 404 });
    if (isChannel) return NextResponse.json({ success: false, error: 'That is a channel or group, not a personal account.' }, { status: 400 });
    const name = title.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
    return NextResponse.json({ success: true, username: raw, name });
  } catch {
    return NextResponse.json({ success: false, error: 'Could not check right now - you can still continue.' }, { status: 503 });
  }
}
