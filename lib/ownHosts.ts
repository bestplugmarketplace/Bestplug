// Shared across middleware.ts, app/layout.tsx, and app/manifest.ts -
// every place that needs to answer "is this request on OUR domain, or
// possibly a connected custom panel domain?" before deciding whether a
// database lookup is even worth doing. One shared list here means all
// three places skip the DB lookup together, consistently.
//
// The store's own domain comes from NEXT_PUBLIC_SITE_URL (and, optionally,
// a comma-separated OWN_HOSTS list for extra domains). *.vercel.app is
// always treated as our own.
function hostsFromEnv(): string[] {
  const out: string[] = [];
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site) {
    try {
      const h = new URL(site).host.toLowerCase();
      out.push(h);
      out.push(h.startsWith('www.') ? h.slice(4) : `www.${h}`);
    } catch {
      // ignore a malformed URL
    }
  }
  for (const part of (process.env.OWN_HOSTS || '').split(',')) {
    const h = part.trim().toLowerCase();
    if (h) out.push(h);
  }
  return out;
}

export const OWN_HOSTS = new Set([
  'bestplugmarketplace.com',
  'www.bestplugmarketplace.com',
  'localhost:3000',
  'localhost',
  ...hostsFromEnv(),
]);

export function isOwnHost(host: string): boolean {
  return OWN_HOSTS.has(host.toLowerCase()) || host.endsWith('.vercel.app');
}
