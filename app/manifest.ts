import { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { isOwnHost } from '@/lib/ownHosts';

// Next.js auto-generates /manifest.webmanifest and injects the correct
// <link rel="manifest"> tag from this file - no manual head tag needed.
// The service worker (public/sw.js) already exists for push
// notifications, which is the other piece a PWA needs to be installable -
// this file was the only missing part.
//
// Made request-aware the same way as generateMetadata() in layout.tsx -
// without this, a panel customer tapping "Add to Home Screen" on mobile
// would get YOUR name and icon on their home screen, not the panel
// they're actually using. A data-URI logo (how panel owners upload
// theirs) can't be used here either - manifest icons must be real URLs
// the OS can fetch - so that case falls back to the default icon rather
// than breaking the install prompt entirely.
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const DEFAULT: MetadataRoute.Manifest = {
    name: "BestPlugMarketplace",
    short_name: 'BestPlugMarketplace',
    description: 'Virtual numbers, SMM services, and accounts - all in one wallet.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#16a34a',
    icons: [
      { src: '/logo-mark.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/logo-mark.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };

  try {
    const headersList = await headers();
    const host = headersList.get('x-forwarded-host') || headersList.get('host') || '';

    // Same fix as generateMetadata() in layout.tsx - skip the DB lookup
    // entirely for our own domain, which is the overwhelming majority
    // of manifest fetches.
    if (isOwnHost(host)) return DEFAULT;

    await dbConnect();
    const owner = await User.findOne({
      'panelOwner.customDomain': host,
      'panelOwner.customDomainStatus': 'connected',
    }).select('panelOwner.displayName panelOwner.logoUrl panelOwner.accentColor panelOwner.slug');

    if (owner?.panelOwner?.displayName) {
      const { displayName, logoUrl, accentColor, slug } = owner.panelOwner;
      // Same fix as generateMetadata() in layout.tsx - a data-URI logo
      // can't be used directly as a PWA install icon (the OS fetches it
      // by URL), so this uses the /api/panel/[slug]/logo route to serve
      // it as a real image instead of falling back to our own icon.
      const usableIcon = logoUrl ? `https://${host}/api/panel/${slug}/logo` : '/logo-mark.png';
      return {
        ...DEFAULT,
        name: displayName,
        short_name: displayName.slice(0, 12),
        description: DEFAULT.description,
        theme_color: accentColor || DEFAULT.theme_color,
        icons: [
          { src: usableIcon, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: usableIcon, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      };
    }
  } catch (err) {
    // Same defensive-by-design approach as middleware.ts/layout.tsx - a
    // DB hiccup here should never break the manifest, just fall back to
    // our own default branding for that one request.
    console.error('manifest panel lookup failed:', err);
  }

  return DEFAULT;
}
