import { NextResponse } from 'next/server';
import { boostproviderRequest } from '@/lib/boostprovider';
import { getMarkups, computeMarkup, toNgn } from '@/lib/pricing';
import { getUserId } from '@/lib/auth';
import { getPanelMarkup, applyPanelMarkup } from '@/lib/panelPricing';
import { SMM_AVAILABLE, SMM_UNAVAILABLE_MESSAGE } from '@/lib/smmAvailability';
import dbConnect from '@/lib/mongodb';
import { cleanProviderText, cleanProviderName } from '@/lib/providerText';
import User from '@/models/User';

export async function GET(request: Request) {
  if (!SMM_AVAILABLE) {
    return NextResponse.json({ success: false, error: SMM_UNAVAILABLE_MESSAGE, services: [] }, { status: 503 });
  }

  try {
    const userId = await getUserId(request);
    const { percent: panelPercent } = await getPanelMarkup(userId, 'smm');

    // A personal discount is shown as a genuinely reduced price here,
    // not a silent wallet credit-back after purchase - so the customer
    // can actually see they're getting a deal, per explicit request.
    let discountPercent = 0;
    if (userId) {
      await dbConnect();
      const user = await User.findById(userId).select('personalDiscountPercent');
      discountPercent = user?.personalDiscountPercent || 0;
    }

    const data = await boostproviderRequest('services');
    const markups = await getMarkups();

    // JAP quotes `rate` in USD per 1000 units - convert to NGN first, then
    // apply the markup on top, so the price shown here (in ₦) matches what
    // smm/order actually charges.
    const services = Array.isArray(data)
      ? data.map((s: any) => {
          const marked = applyPanelMarkup(computeMarkup(toNgn(parseFloat(s.rate) || 0), markups.smm), panelPercent);
          const rate = discountPercent > 0 ? Math.round(marked * (1 - discountPercent / 100) * 100) / 100 : marked;
          // Provider-written text must not point customers back to the provider.
          const safe: Record<string, any> = {
            name: cleanProviderName(s.name, 'Service'),
            category: cleanProviderName(s.category, 'Other'),
          };
          for (const k of ['desc', 'description']) {
            if (typeof s[k] === 'string') safe[k] = cleanProviderText(s[k]) ?? '';
          }
          return { ...s, ...safe, rate, originalRate: discountPercent > 0 ? marked : undefined, discountPercent: discountPercent || undefined };
        })
      : data;

    return NextResponse.json({ success: true, services });
  } catch (error: any) {
    console.error('SMM services error:', error.message || error);
    return NextResponse.json({ success: false, error: 'Failed to load services' }, { status: 500 });
  }
}
