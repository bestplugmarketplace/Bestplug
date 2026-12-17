import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { listForCustomer } from '@/lib/premium';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const userId = await getUserId(request);
  return NextResponse.json({ success: true, products: await listForCustomer(userId) });
}
