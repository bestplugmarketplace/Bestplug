import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { isOwnHost } from '@/lib/ownHosts';

export const dynamic = 'force-dynamic';

// Lets any CLIENT component (Navbar, Footer, anything that needs to
// know "am I being viewed through someone's own branded domain right
// now") find out, without needing to thread server-side host detection
// through Next.js's middleware/server-component pipeline into 'use
// client' code - same lightweight "call an API route" pattern already
// used everywhere else in Child Panel, just reused here for branding
// instead of pricing.
export async function GET(request: Request) {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';

  // This is called twice on every single normal page load (once from
  // Navbar, once from Footer) - skipping the DB lookup for our own
  // domain, which is the overwhelming majority of traffic, matters even
  // more here than the equivalent fix in generateMetadata()/manifest().
  if (isOwnHost(host)) {
    return NextResponse.json({ isPanelDomain: false });
  }

  await dbConnect();
  const owner = await User.findOne({
    'panelOwner.customDomain': host,
    'panelOwner.customDomainStatus': 'connected',
  }).select('panelOwner.displayName panelOwner.logoUrl panelOwner.accentColor panelOwner.contactLink');

  const responseBody = owner?.panelOwner
    ? {
        isPanelDomain: true,
        displayName: owner.panelOwner.displayName,
        logoUrl: owner.panelOwner.logoUrl || null,
        accentColor: owner.panelOwner.accentColor || '#16a34a',
        contactLink: owner.panelOwner.contactLink || null,
      }
    : { isPanelDomain: false };

  return NextResponse.json(responseBody, {
    headers: {
      // A panel owner changing their logo/color/name is an infrequent,
      // deliberate action - a short cache here means repeat page loads
      // within this window skip the database entirely (served from the
      // browser's own cache), on top of the earlier fix that already
      // cut this from 2-4 calls per page down to 1. A brief delay
      // before a just-changed setting shows up everywhere is a fair
      // tradeoff for meaningfully less database load on every
      // navigation.
      'Cache-Control': 'private, max-age=60',
    },
  });
}
