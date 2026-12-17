import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

// Panel owners upload their logo as a data URI (base64, embedded
// directly in the page) - that works fine for normal in-page <img>
// tags, but breaks anywhere an EXTERNAL service needs to fetch the
// image via a real URL: social platforms generating a link preview
// (WhatsApp, X, Telegram), and the OS reading a PWA manifest icon when
// someone taps "Add to Home Screen." Both of those were silently
// falling back to OUR logo instead, which is exactly what showed up in
// a real WhatsApp share test. This route decodes the stored data URI
// and serves it as a real image response, giving those external
// fetchers something they can actually retrieve.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  await dbConnect();
  const owner = await User.findOne({ 'panelOwner.slug': slug.toLowerCase() }).select('panelOwner.logoUrl');

  const logoUrl = owner?.panelOwner?.logoUrl;
  const match = logoUrl && /^data:(image\/[a-zA-Z+]+);base64,(.+)$/.exec(logoUrl);

  if (!match) {
    return NextResponse.json({ error: 'No logo set for this panel' }, { status: 404 });
  }

  const [, mimeType, base64Data] = match;
  const buffer = Buffer.from(base64Data, 'base64');

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': mimeType,
      // A day of caching - long enough to help repeated crawler
      // fetches, short enough that an updated logo shows up reasonably
      // soon after a panel owner changes it in settings.
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
