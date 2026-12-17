import { NextResponse } from 'next/server';
import { getPrices } from '@/lib/tigerSms';
import { toNgn, getMarkups, computeMarkup } from '@/lib/pricing';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const country = new URL(req.url).searchParams.get('country');
    if (!country) {
      return NextResponse.json(
        { success: false, error: 'Country parameter required' },
        { status: 400 }
      );
    }

    const userId = await getUserId(req);
    const { percent: panelPercent } = await getPanelMarkup(userId, 'numbers');

    const services = await getPrices(country);
    const markups = await getMarkups();
    const withNgnPrice = services.map((s) => ({
      ...s,
      priceNgn: applyPanelMarkup(computeMarkup(toNgn(s.price), markups.numbers), panelPercent),
    }));
    return NextResponse.json({ success: true, services: withNgnPrice });
  } catch (e: any) {
    console.error('Get services error:', e);
    return NextResponse.json(
      { success: false, error: 'Failed to load services' },
      { status: 500 }
    );
  }
}
