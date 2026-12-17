import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import { clearCooldown, getCooldowns, type ServiceKey } from '@/lib/providerCooldown';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return NextResponse.json({ success: true, cooldowns: await getCooldowns() });
}

// { key? } - resume one service (or all) after topping up the provider.
export async function DELETE(request: Request) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { key } = await request.json().catch(() => ({}));
  await clearCooldown(key ? (String(key) as ServiceKey) : undefined);
  return NextResponse.json({ success: true });
}
