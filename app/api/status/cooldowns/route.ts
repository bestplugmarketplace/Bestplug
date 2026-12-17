import { NextResponse } from 'next/server';
import { getCooldowns } from '@/lib/providerCooldown';

export const dynamic = 'force-dynamic';

// Public: which services are on a short cool down right now (no reasons).
export async function GET() {
  const list = await getCooldowns();
  return NextResponse.json(
    { success: true, cooldowns: list.map(({ key, label, minutesLeft }) => ({ key, label, minutesLeft })) },
    { headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30' } },
  );
}
