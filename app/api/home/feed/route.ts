import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup } from '@/lib/panelPricing';
import { GET as getLogs } from '@/app/api/logs/products/route';
import { GET as getCatalog } from '@/app/api/catalog/products/route';

export const dynamic = 'force-dynamic';

// Small, pre-grouped product feed for the home page: the top 3 products per
// category plus counts (a few KB) instead of the full ~4,000-product list.
// Cached for 60s per store (main site or each child panel), since prices
// only differ between stores.

interface Item { id: string; name: string; price: number; stock: number | null }
interface Section { name: string; total: number; top: Item[] }

const PER_SECTION = 3;
const MAX_SECTIONS = 12;
const TTL = 60_000;
const cache = new Map<string, { at: number; sections: Section[] }>();

function build(list: any[]): Section[] {
  const groups = new Map<string, Item[]>();
  for (const p of list) {
    const k = p.category || p.mainCategory || 'Other';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push({ id: String(p.id), name: p.name, price: Number(p.price) || 0, stock: typeof p.stock === 'number' ? p.stock : null });
  }
  const inStock = (p: Item) => p.stock === null || p.stock > 0;
  return [...groups.entries()]
    .map(([name, items]) => {
      const available = items.filter(inStock).length;
      const top = [...items].sort((a, b) => Number(inStock(b)) - Number(inStock(a)) || (b.stock ?? 0) - (a.stock ?? 0)).slice(0, PER_SECTION);
      return { name, total: items.length, available, top };
    })
    .filter((s) => s.available > 0)
    // Real platforms first by how much is in stock; the catch-all "Other" last.
    .sort((a, b) => Number(a.name === 'Other') - Number(b.name === 'Other') || b.available - a.available)
    .slice(0, MAX_SECTIONS)
    .map(({ name, total, top }) => ({ name, total, top }));
}

export async function GET(request: Request) {
  const userId = await getUserId(request);
  const { panelOwnerId } = await getPanelMarkup(userId, 'logs');
  const key = panelOwnerId ? String(panelOwnerId) : 'main';
  const hit = cache.get(key);
  const cacheHeaders = { 'Cache-Control': userId ? 'private, max-age=30' : 'public, s-maxage=60, stale-while-revalidate=600' };
  if (hit && Date.now() - hit.at < TTL) return NextResponse.json({ success: true, sections: hit.sections, cached: true }, { headers: cacheHeaders });

  const [logsRes, catRes] = await Promise.all([getLogs(request).catch(() => null), getCatalog(request).catch(() => null)]);
  const [logs, cat] = await Promise.all([logsRes?.json().catch(() => ({})) ?? {}, catRes?.json().catch(() => ({})) ?? {}]);
  const list = [
    ...(Array.isArray((logs as any)?.products) ? (logs as any).products : []),
    ...(Array.isArray((cat as any)?.products) ? (cat as any).products.filter((p: any) => p.productType !== 'physical') : []),
  ];
  const sections = build(list);
  if (sections.length) cache.set(key, { at: Date.now(), sections });
  return NextResponse.json({ success: true, sections }, { headers: cacheHeaders });
}
