import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { seedStarter } from '@/lib/premium';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return NextResponse.json({ success: true, added: await seedStarter() });
}
