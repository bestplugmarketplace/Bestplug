import { NextResponse } from 'next/server';
import { boostproviderRequest } from '@/lib/boostprovider';
import { getServices } from '@/lib/benotp';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { SMM_AVAILABLE } from '@/lib/smmAvailability';
import { inferHstoraCategory } from '@/lib/hstora';
import { getVisibleProducts as getHstoraProducts } from '@/lib/logVisibility';
import { cleanProviderName } from '@/lib/providerText';

export const dynamic = 'force-dynamic';

// Public "from" prices for the homepage - the same maths the SMM and Numbers
// pages use (provider cost + admin markup), with no personal discount or
// child-panel markup applied, so these are the main store's base prices.
// Cached for 10 minutes (stale copy served if a provider is down).

const PLATFORMS = [
  { key: 'instagram', label: 'Instagram', icon: '📸', metrics: [['Followers', 'follower'], ['Likes', 'like']] },
  { key: 'tiktok', label: 'TikTok', icon: '🎵', metrics: [['Followers', 'follower'], ['Likes', 'like']] },
  { key: 'youtube', label: 'YouTube', icon: '▶️', metrics: [['Subscribers', 'subscriber'], ['Views', 'view']] },
  { key: 'facebook', label: 'Facebook', icon: '📘', metrics: [['Followers', 'follower'], ['Likes', 'like']] },
  { key: 'telegram', label: 'Telegram', icon: '✈️', metrics: [['Members', 'member'], ['Views', 'view']] },
  { key: 'twitter', label: 'X / Twitter', icon: '🐦', metrics: [['Followers', 'follower'], ['Likes', 'like']] },
] as const;

const NUMBER_SERVICES = [
  ['WhatsApp', 'whatsapp'],
  ['Telegram', 'telegram'],
  ['Instagram', 'instagram'],
  ['Facebook', 'facebook'],
  ['TikTok', 'tiktok'],
  ['Google', 'google'],
] as const;

const JUNK = /\b(test|free|trial|sample)\b/i;
let cache: any = null;
let cacheAt = 0;
const TTL = 10 * 60 * 1000;

async function build() {
  const markups = await getMarkups();

  const smm: { label: string; icon: string; items: { metric: string; from: number }[] }[] = [];
  if (SMM_AVAILABLE) {
    // One provider being down must not hide the other sections.
    let list: any[] = [];
    try {
      const data = await boostproviderRequest('services');
      list = Array.isArray(data) ? data : [];
    } catch (e: any) {
      console.error('[public prices] smm failed:', e?.message || e);
    }
    for (const p of PLATFORMS) {
      const items: { metric: string; from: number }[] = [];
      for (const [metric, kw] of p.metrics) {
        let best: number | null = null;
        for (const s of list) {
          const cat = String(s.category || '').toLowerCase();
          const name = String(s.name || '').toLowerCase();
          if (!cat.includes(p.key) && !(p.key === 'twitter' && cat.includes('x '))) continue;
          if (!name.includes(kw) || JUNK.test(name)) continue;
          const rate = computeMarkup(toNgn(parseFloat(s.rate) || 0), markups.smm);
          if (rate > 0 && (best === null || rate < best)) best = rate;
        }
        if (best !== null) items.push({ metric, from: Math.ceil(best) });
      }
      if (items.length) smm.push({ label: p.label, icon: p.icon, items });
    }
  }

  const numbers: { service: string; from: number }[] = [];
  try {
    const services = await getServices('usa1');
    for (const [label, kw] of NUMBER_SERVICES) {
      let best: number | null = null;
      for (const s of services) {
        if (s.available === false) continue;
        if (!String(s.name || '').toLowerCase().includes(kw)) continue;
        const price = computeMarkup(s.price, markups.numbers);
        if (price > 0 && (best === null || price < best)) best = price;
      }
      if (best !== null) numbers.push({ service: label, from: Math.ceil(best) });
    }
  } catch (e: any) {
    console.error('[public prices] numbers failed:', e?.message || e);
  }

  // Which kinds of accounts are in stock right now (names + listing counts
  // only; account prices vary per listing and are shown in the dashboard).
  const accounts: { category: string; count: number }[] = [];
  if (process.env.HSTORA_API_KEY && process.env.HSTORA_API_SECRET) {
    try {
      const counts = new Map<string, number>();
      for (const l of await getHstoraProducts()) {
        const stock = (l as any).stock_available;
        if (typeof stock === 'number' && stock <= 0) continue;
        const cat = cleanProviderName(inferHstoraCategory(l.name, l as unknown as Record<string, any>), '');
        if (!cat || cat === 'Other') continue;
        counts.set(cat, (counts.get(cat) || 0) + 1);
      }
      for (const [category, count] of [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) {
        accounts.push({ category, count });
      }
    } catch (e: any) {
      console.error('[public prices] accounts failed:', e?.message || e);
    }
  }

  return { smm, numbers, accounts };
}

export async function GET() {
  const now = Date.now();
  if (cache && now - cacheAt < TTL) {
    return NextResponse.json({ success: true, ...cache }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' } });
  }
  try {
    const fresh = await build();
    const empty = !fresh.smm.length && !fresh.numbers.length && !fresh.accounts.length;
    if (!empty || !cache) cache = fresh;
    // Retry sooner when a section came back empty (provider hiccup).
    cacheAt = fresh.smm.length && fresh.numbers.length ? now : now - TTL + 60 * 1000;
  } catch (e: any) {
    console.error('[public prices] failed:', e?.message || e);
    if (!cache) return NextResponse.json({ success: false, smm: [], numbers: [], accounts: [] }, { status: 503 });
  }
  return NextResponse.json({ success: true, ...cache }, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' } });
}
