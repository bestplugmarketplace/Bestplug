import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import LogVisibility from '@/models/LogVisibility';
import { clearLogVisibilityCache, getLogVisibility } from '@/lib/logVisibility';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return NextResponse.json({ success: true, rules: await getLogVisibility(true) });
}

const clean = (v: unknown): string[] =>
  Array.isArray(v)
    ? [...new Set(v.map((x) => String(x).trim()).filter(Boolean))].slice(0, 5000)
    : [];

// Body (any combination):
//   { hideIds: [...], unhideIds: [...] }      - bulk mark / unmark products
//   { categories: [...] }                      - replace hidden categories
//   { keywords: [...] }                        - replace hidden keywords
export async function PATCH(request: Request) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  await dbConnect();

  const update: Record<string, any> = {};
  const hide = clean(body.hideIds);
  const unhide = clean(body.unhideIds);
  if (body.categories !== undefined) update.$set = { ...(update.$set || {}), hiddenCategories: clean(body.categories) };
  if (body.keywords !== undefined)
    update.$set = { ...(update.$set || {}), hiddenKeywords: clean(body.keywords).map((k) => k.toLowerCase()) };

  // $addToSet and $pull can't touch the same field in one update, so run
  // them as two steps.
  await LogVisibility.updateOne(
    { key: 'hstora' },
    { ...update, ...(hide.length ? { $addToSet: { hiddenIds: { $each: hide } } } : {}) },
    { upsert: true },
  );
  if (unhide.length) await LogVisibility.updateOne({ key: 'hstora' }, { $pull: { hiddenIds: { $in: unhide } } });

  clearLogVisibilityCache();
  return NextResponse.json({ success: true, rules: await getLogVisibility(true) });
}
