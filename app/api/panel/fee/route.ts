import { NextResponse } from 'next/server';
import { getPanelActivationFee } from '@/lib/panelFee';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ success: true, fee: await getPanelActivationFee() });
}
