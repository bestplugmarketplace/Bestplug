import { NextResponse } from 'next/server';

// The BenOTP-sourced accounts provider ("buyacc1") has been retired -
// only HStora logs and your own curated Catalog stock remain on
// /accounts. This endpoint is kept (rather than deleted) only so any
// stale bookmark or old order-history link that still calls it gets a
// clean empty list instead of a 404 or a dead import - it does nothing
// live anymore.
export async function GET() {
  return NextResponse.json({ success: true, products: [], count: 0 });
}
