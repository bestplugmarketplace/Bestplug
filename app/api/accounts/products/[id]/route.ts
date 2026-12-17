import { NextResponse } from 'next/server';

// The BenOTP-sourced accounts provider ("buyacc1") has been retired -
// see /api/accounts/products for the same note. Any single-product
// lookup against this source now returns "not found" instead of
// calling a provider that no longer backs this feature.
export async function GET() {
  return NextResponse.json({ success: false, error: 'This product is no longer available' }, { status: 404 });
}
