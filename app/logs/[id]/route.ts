import { NextResponse } from 'next/server';

// Redirects an old /logs/[id] link to the same item's page under
// /accounts/[id] - the merged detail page there already handles a
// buyacc2_ prefixed id correctly (routing it to the logs API/buy
// endpoint internally), so the actual item still resolves correctly,
// just under the new unified URL.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return NextResponse.redirect(new URL(`/accounts/${id}`, request.url));
}
