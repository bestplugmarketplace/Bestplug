import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import CatalogProduct from '@/models/CatalogProduct';
import { getAllListings } from '@/lib/accszone';
import { inferHstoraCategory } from '@/lib/hstora';
import { getVisibleProducts as getHstoraProducts } from '@/lib/logVisibility';
import { boostproviderRequest } from '@/lib/boostprovider';
import { SMM_AVAILABLE } from '@/lib/smmAvailability';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';

const MAX_RESULTS_PER_TYPE = 15;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();

  if (!q) {
    return NextResponse.json({ success: true, results: [] });
  }

  const userId = await getUserId(request);
  // Fetched once, not per result - this is a display-only route (the
  // real charge happens on the actual product page, already panel-aware
  // there), but showing a different price here than what they'll
  // actually pay would be misleading, not just cosmetic.
  const [accountsPanel, logsPanel, smmPanel, catalogPanel] = await Promise.all([
    getPanelMarkup(userId, 'accounts'),
    getPanelMarkup(userId, 'logs'),
    getPanelMarkup(userId, 'smm'),
    getPanelMarkup(userId, 'catalog'),
  ]);

  const markups = await getMarkups();
  const results: Array<{
    type: 'account' | 'smm' | 'catalog';
    id: string;
    name: string;
    category?: string;
    price: number;
    href: string;
  }> = [];

  try {
    const listings = await getAllListings();

    for (const listing of listings) {
      const name = listing.title || '';
      const category = listing.subcategory?.title || listing.category?.title || '';
      if (name.toLowerCase().includes(q) || category.toLowerCase().includes(q)) {
        const baseUnitPriceUsd = parseFloat(String(listing.price));
        results.push({
          type: 'account',
          id: `buyacc1_${listing.id}`,
          name,
          category,
          price: isNaN(baseUnitPriceUsd) ? 0 : applyPanelMarkup(computeMarkup(toNgn(baseUnitPriceUsd), markups.accounts), accountsPanel.percent),
          href: `/accounts/buyacc1_${listing.id}`,
        });
        if (results.filter((r) => r.type === 'account').length >= MAX_RESULTS_PER_TYPE) break;
      }
    }
  } catch {
    // Provider unavailable — skip this source, don't fail the whole search
  }

  try {
    const hstoraProducts = await getHstoraProducts();

    for (const p of hstoraProducts) {
      const name = p.name || '';
      if (name.toLowerCase().includes(q)) {
        // Trust HStora's own `currency` field rather than assuming USD -
        // see the matching fix in /api/logs/products.
        const baseUnitPriceNgn =
          p.currency && String(p.currency).toUpperCase() !== 'USD' ? (p.price || 0) : toNgn(p.price || 0);
        results.push({
          type: 'account',
          id: `buyacc2_${p.id}`,
          name,
          category: inferHstoraCategory(name, p as unknown as Record<string, any>),
          price: applyPanelMarkup(computeMarkup(baseUnitPriceNgn, markups.accounts), logsPanel.percent),
          href: `/logs/buyacc2_${p.id}`,
        });
        if (results.filter((r) => r.type === 'account').length >= MAX_RESULTS_PER_TYPE) break;
      }
    }
  } catch {
    // Provider unavailable — skip this source, don't fail the whole search
  }

  try {
    if (!SMM_AVAILABLE) throw new Error('SMM unavailable');
    const smmData = await boostproviderRequest('services');
    const services = Array.isArray(smmData) ? smmData : [];

    for (const s of services) {
      const name = s.name || '';
      const category = s.category || '';
      if (name.toLowerCase().includes(q) || category.toLowerCase().includes(q)) {
        const rate = applyPanelMarkup(computeMarkup(toNgn(parseFloat(s.rate) || 0), markups.smm), smmPanel.percent);
        results.push({
          type: 'smm',
          id: String(s.service),
          name,
          category,
          price: rate,
          href: `/smm?service=${s.service}`,
        });
        if (results.filter((r) => r.type === 'smm').length >= MAX_RESULTS_PER_TYPE) break;
      }
    }
  } catch {
    // Provider unavailable — skip this source, don't fail the whole search
  }

  // Your own local catalog (accounts/logs/digital or physical items you
  // stock directly) - this whole category was missing from search
  // entirely before, added long after this route was first built.
  try {
    await dbConnect();
    const catalogProducts = await CatalogProduct.find({ active: true, sellerId: null })
      .select('name category price productType')
      .limit(500)
      .lean();

    for (const p of catalogProducts as any[]) {
      const name = p.name || '';
      const category = p.category || '';
      if (name.toLowerCase().includes(q) || category.toLowerCase().includes(q)) {
        results.push({
          type: 'catalog',
          id: String(p._id),
          name,
          category,
          price: applyPanelMarkup(p.price, catalogPanel.percent),
          href: '/catalog',
        });
        if (results.filter((r) => r.type === 'catalog').length >= MAX_RESULTS_PER_TYPE) break;
      }
    }
  } catch {
    // DB unavailable — skip this source, don't fail the whole search
  }

  return NextResponse.json({ success: true, results });
}
