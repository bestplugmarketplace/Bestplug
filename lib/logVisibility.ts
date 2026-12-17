// Hide rules for HStora logs (admin: /admin/hidden-logs).
import dbConnect from './mongodb';
import LogVisibility from '@/models/LogVisibility';
import { getAllProducts, inferHstoraCategory, type HstoraProduct } from './hstora';

export interface LogVisibilityRules {
  hiddenIds: string[];
  hiddenCategories: string[];
  hiddenKeywords: string[];
}

const EMPTY: LogVisibilityRules = { hiddenIds: [], hiddenCategories: [], hiddenKeywords: [] };
const TTL_MS = 30_000;
let cache: { at: number; rules: LogVisibilityRules } | null = null;

/** The admin's hide rules, cached for 30s per server instance. */
export async function getLogVisibility(fresh = false): Promise<LogVisibilityRules> {
  if (!fresh && cache && Date.now() - cache.at < TTL_MS) return cache.rules;
  try {
    await dbConnect();
    const doc = await LogVisibility.findOne({ key: 'hstora' }).lean<LogVisibilityRules>();
    const rules: LogVisibilityRules = doc
      ? {
          hiddenIds: (doc.hiddenIds || []).map(String),
          hiddenCategories: doc.hiddenCategories || [],
          hiddenKeywords: doc.hiddenKeywords || [],
        }
      : EMPTY;
    cache = { at: Date.now(), rules };
    return rules;
  } catch (e) {
    console.error('Log visibility load failed:', e instanceof Error ? e.message : e);
    return cache?.rules || EMPTY;
  }
}

export function clearLogVisibilityCache() {
  cache = null;
}

export type HiddenReason = 'product' | 'category' | 'keyword' | null;

/** Why a listing is hidden (or null if it shows). */
export function hiddenReason(listing: Pick<HstoraProduct, 'id' | 'name'>, rules: LogVisibilityRules): HiddenReason {
  if (rules.hiddenIds.includes(String(listing.id))) return 'product';
  if (rules.hiddenCategories.length) {
    const cat = inferHstoraCategory(listing.name, listing as unknown as Record<string, any>);
    if (rules.hiddenCategories.includes(cat)) return 'category';
  }
  if (rules.hiddenKeywords.length) {
    const name = String(listing.name || '').toLowerCase();
    if (rules.hiddenKeywords.some((k) => k && name.includes(k.toLowerCase()))) return 'keyword';
  }
  return null;
}

export async function isLogHidden(listing: Pick<HstoraProduct, 'id' | 'name'>): Promise<boolean> {
  return hiddenReason(listing, await getLogVisibility()) !== null;
}

/** HStora products minus everything the admin has hidden. Use this for anything customers see or buy. */
export async function getVisibleProducts(): Promise<HstoraProduct[]> {
  const [all, rules] = await Promise.all([getAllProducts(), getLogVisibility()]);
  if (!rules.hiddenIds.length && !rules.hiddenCategories.length && !rules.hiddenKeywords.length) return all;
  return all.filter((l) => hiddenReason(l, rules) === null);
}
