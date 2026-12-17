import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { verifyAdmin } from '@/lib/adminAuth';
import { deliverOrder, refundOrder } from '@/lib/premium';

export const dynamic = 'force-dynamic';

// { action: 'deliver' | 'refund', message? }
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdmin(request))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return NextResponse.json({ success: false, error: 'Bad id' }, { status: 400 });
  const { action, message } = await request.json().catch(() => ({}));
  const msg = String(message || '').trim();
  const r = action === 'deliver' ? await deliverOrder(id, msg) : action === 'refund' ? await refundOrder(id, msg) : { ok: false as const, error: 'Unknown action' };
  if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  return NextResponse.json({ success: true });
}
