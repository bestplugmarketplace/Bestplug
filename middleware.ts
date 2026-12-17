import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { isOwnHost } from '@/lib/ownHosts';
import { apiKeyFromRequest, checkApiKeyLimit } from '@/lib/apiKeyLimit';

// Node.js runtime (not the default Edge runtime) - needed because this
// looks up a custom domain in MongoDB via Mongoose, which Edge doesn't
// support.
export const config = {
  runtime: 'nodejs',
  matcher: [
    // Skip static assets, images, and Next internals entirely - this
    // check should only ever run for actual page requests.
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
    // API routes are matched separately, below, purely for CORS - the
    // custom-domain logic further down never runs for these (handled by
    // the early return in the branch right below).
    '/api/:path*',
  ],
};

// Lets a developer call the public API (/developers) directly from their
// OWN website's client-side JS, not just from a server/script. Safe to
// allow any origin here specifically because auth is a Bearer API key a
// caller's JS must explicitly attach - unlike a cookie, browsers never
// send it automatically cross-origin, so there's no CSRF exposure from
// opening this up widely.
function withCors(response: NextResponse): NextResponse {
  response.headers.set('Access-Control-Allow-Origin', '*');
  response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  response.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  response.headers.set('Access-Control-Max-Age', '86400');
  return response;
}

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    // A preflight request never reaches the route handler itself - it
    // just needs a quick, CORS-headered 204 so the browser knows the
    // real request is allowed, then the browser sends that real request
    // as a separate call.
    if (request.method === 'OPTIONS') {
      return withCors(new NextResponse(null, { status: 204 }));
    }
    // API-key callers: enforce the per-key rate limit here so going over it
    // returns a proper 429 with Retry-After, on every endpoint at once.
    const apiKey = apiKeyFromRequest(request);
    if (apiKey) {
      const limit = await checkApiKeyLimit(apiKey);
      if (!limit.allowed) {
        const retry = String(limit.retryAfterSeconds || 60);
        const res = NextResponse.json(
          { success: false, error: `Too many requests. Limit is ${limit.limit} per minute - try again in ${retry}s.` },
          { status: 429, headers: { 'Retry-After': retry, 'X-RateLimit-Limit': String(limit.limit), 'X-RateLimit-Remaining': '0' } },
        );
        res.headers.set('Access-Control-Expose-Headers', 'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining');
        return withCors(res);
      }
      if (limit.limit !== undefined) {
        const next = NextResponse.next();
        next.headers.set('X-RateLimit-Limit', String(limit.limit));
        next.headers.set('X-RateLimit-Remaining', String(limit.remaining ?? 0));
        next.headers.set('Access-Control-Expose-Headers', 'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining');
        return withCors(next);
      }
    }
    return withCors(NextResponse.next());
  }

  const host = request.headers.get('host') || '';

  // Vercel preview deployments (*.vercel.app) and our own real domains -
  // never a custom panel domain, skip the lookup entirely. Now shared
  // with generateMetadata() and manifest(), which used to each do this
  // DB lookup unconditionally on every request - a real, avoidable
  // driver of Vercel's Fluid Active CPU usage.
  if (isOwnHost(host)) {
    // /shop/[slug] is meant to be reached ONLY via the internal rewrite
    // below, when a visitor's own custom domain is connected - it's not
    // a public path on our own domain. Blocking direct navigation here
    // (yourdomain.com/shop/whatever) means a branded panel only
    // ever exists on a seller's own domain, never as a free fallback
    // that undermines the point of paying for one.
    if (request.nextUrl.pathname.startsWith('/shop/')) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  // Defensive by design: ANY failure here (DB hiccup, unexpected data
  // shape, etc.) falls through to normal routing rather than blocking
  // the request - this runs on every single page load, so it must never
  // be able to take the whole site down. Worst case for a genuine
  // custom-domain visitor on a transient failure is one reload showing
  // our own homepage instead of their panel - never a hard error.
  try {
    await dbConnect();
    const owner = await User.findOne({
      'panelOwner.customDomain': host,
      'panelOwner.customDomainStatus': 'connected',
    }).select('panelOwner.slug');

    if (owner?.panelOwner?.slug) {
      // Only the ROOT path gets the branded landing page rewrite -
      // /shop/[slug]/numbers, /shop/[slug]/smm etc. were never built as
      // real routes, so rewriting EVERY path there (the previous
      // behavior) meant clicking anything beyond the homepage 404'd.
      // Every other path (numbers, smm, catalog, marketplace, login,
      // dashboard, orders, everything) now passes through completely
      // untouched, serving the real site pages directly under the
      // custom domain - the visitor never leaves it, exactly what a
      // white-label panel needs. Those real pages already apply the
      // panel's pricing correctly based on WHO is logged in (see
      // lib/panelPricing.ts), not which URL they're on, so nothing
      // about pricing changes here.
      if (request.nextUrl.pathname === '/') {
        const url = request.nextUrl.clone();
        url.pathname = `/shop/${owner.panelOwner.slug}`;
        return NextResponse.rewrite(url);
      }
      return NextResponse.next();
    }
  } catch (err) {
    console.error('Custom domain middleware lookup failed:', err);
  }

  return NextResponse.next();
}
