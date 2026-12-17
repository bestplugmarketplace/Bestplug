import { NextResponse } from 'next/server';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { getProduct, inferHstoraCategory } from '@/lib/hstora';
import { isLogHidden } from '@/lib/logVisibility';
import { cleanProviderText, cleanProviderName } from '@/lib/providerText';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { getV2Product, isV2Id, V2_SECTION } from '@/lib/sammyLogs';
import dbConnect from '@/lib/mongodb';
import HstoraPriceOverride from '@/models/HstoraPriceOverride';
import PanelItemPrice from '@/models/PanelItemPrice';

// Single-item detail lookup for buyacc2 (HStora). The bulk /api/logs/products
// list endpoint doesn't carry the full `description`/`short_description`
// (buyer instructions) field - only the single product endpoint does - so
// the product detail page hits this route to fill that in instead of
// trusting the list response.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getUserId(request);
  const { percent: panelPercent, panelOwnerId } = await getPanelMarkup(userId, 'logs');
  const markups = await getMarkups();

  // Logs V2 (bought through the supplier account).
  const { id: v2Id } = await params;
  if (isV2Id(v2Id)) {
    const p = await getV2Product(v2Id).catch(() => null);
    if (!p) return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    return NextResponse.json({
      success: true,
      product: {
        id: p.id,
        name: p.name,
        category: p.category,
        mainCategory: V2_SECTION,
        price: applyPanelMarkup(computeMarkup(p.price, markups.accounts), panelPercent),
        stock: p.stock,
        instructions: p.instructions ?? '',
        video: null,
        source: 'buyacc3',
        instantDelivery: true,
      },
    });
  }

  if (!process.env.HSTORA_API_KEY || !process.env.HSTORA_API_SECRET) {
    return NextResponse.json(
      { success: false, error: 'HStora API key not configured' },
      { status: 500 }
    );
  }

  const { id } = await params;
  const rawId = id.replace(/^buyacc2_/, '');

  try {
    const [listing] = await Promise.all([getProduct(rawId), dbConnect()]);
    if (await isLogHidden(listing)) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }
    const category = inferHstoraCategory(listing.name, listing as unknown as Record<string, any>);

    // A panel owner's own final price takes priority over everything
    // else - used exactly as they set it, no markup stacked on top.
    const panelPrice = panelOwnerId
      ? await PanelItemPrice.findOne({ panelOwnerId, itemType: 'hstora', itemId: rawId }).select('finalPrice').lean()
      : null;

    let price: number;
    if (panelPrice && (panelPrice as any).finalPrice !== undefined) {
      price = (panelPrice as any).finalPrice;
    } else {
      const override = await HstoraPriceOverride.findOne({ hstoraProductId: rawId }).select('customBasePrice').lean();
      const realCurrentPrice =
        listing.currency && listing.currency.toUpperCase() !== 'USD'
          ? (listing.price || 0)
          : toNgn(listing.price || 0);
      // An override replaces the BASE price, but can never go below
      // HStora's real current price - same floor as the list route, so
      // this page's shown price always matches what buy actually charges.
      const basePrice =
        (override as any)?.customBasePrice !== undefined
          ? Math.max((override as any).customBasePrice, realCurrentPrice)
          : realCurrentPrice;
      price = applyPanelMarkup(computeMarkup(basePrice, markups.accounts), panelPercent);
    }

    const product = {
      id: `buyacc2_${listing.id}`,
      name: cleanProviderName(listing.name, 'Product'),
      category,
      mainCategory: category,
      price,
      stock: typeof listing.stock_available === 'number' ? listing.stock_available : null,
      // If cleaning the full description leaves nothing, fall back to the short one
      // (previously such products showed "No additional instructions").
      instructions: cleanProviderText(listing.description) || cleanProviderText(listing.short_description),
      video: null,
      source: 'buyacc2',
      // Only available on this single-product endpoint, not the bulk list
      // - confirmed field from HStora's own real docs example. Undefined
      // (not false) when absent, so the frontend can distinguish "we don't
      // know" from "confirmed not instant".
      instantDelivery: listing.rules?.instant_delivery,
    };

    return NextResponse.json({ success: true, product });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'HStora network error' },
      { status: 500 }
    );
  }
}
