import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { gatewayStatus, removeGatewayKeys, saveGatewayKeys } from '@/lib/panelGateway';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ success: true, ...(await gatewayStatus(userId)) });
}

// { publicKey, secretKey }
export async function PUT(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const r = await saveGatewayKeys(userId, body.publicKey, body.secretKey);
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  return NextResponse.json({ success: true, ...(await gatewayStatus(userId)) });
}

export async function DELETE(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  await removeGatewayKeys(userId);
  return NextResponse.json({ success: true });
}
