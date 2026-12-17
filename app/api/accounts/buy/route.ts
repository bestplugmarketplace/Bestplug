import { NextResponse } from 'next/server';

// The BenOTP-sourced accounts provider ("buyacc1") has been retired -
// /accounts now only lists HStora logs (buy via /api/logs/buy) and your
// own curated Catalog stock (buy via /api/catalog/buy). This endpoint is
// kept, rather than deleted, so any stale client still pointed at it
// fails cleanly with a clear message instead of a broken import or a
// silent 404.
export async function POST() {
  return NextResponse.json(
    { success: false, error: 'This product source is no longer available' },
    { status: 410 }
  );
}
