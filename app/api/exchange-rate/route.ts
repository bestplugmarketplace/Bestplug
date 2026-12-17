import { NextResponse } from 'next/server';
import { USD_TO_NGN_RATE } from '@/lib/pricing';

// Public, read-only - just the display conversion rate, not a secret.
// Served from an API route (rather than baked in as NEXT_PUBLIC_) so the
// value stays live if the env var is ever changed, without needing a
// rebuild/redeploy for the frontend to pick it up.
export async function GET() {
  return NextResponse.json({ success: true, rate: USD_TO_NGN_RATE }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
}
