import { isOwnHost } from '@/lib/ownHosts';

// Email links (verification, password reset, resend-verification) were
// always built from NEXT_PUBLIC_SITE_URL - a single, fixed env var that
// always points at the store's own domain regardless of which domain the
// user actually registered through. That meant a Pee MOBILE customer
// clicking "verify your email" got yanked off peemobile.store entirely
// and landed on OUR domain instead - not just a branding miss, an
// actual navigation bug taking them off the panel they were using.
//
// Vercel only routes a request to this app at all if the host is
// already a domain properly connected to this project - so any host
// reaching here is safe to build a URL from directly, no extra
// database check needed (unlike middleware, which needs the DB lookup
// to know WHICH panel owns a given domain, not just whether it's
// valid).
export function getRequestBaseUrl(request: Request): string {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';

  if (!host || isOwnHost(host)) {
    return process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  }

  return `https://${host}`;
}
