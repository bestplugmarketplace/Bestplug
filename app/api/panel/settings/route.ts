import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId).select('panelOwner');
  if (!user?.panelOwner?.slug) {
    return NextResponse.json({ success: true, panelOwner: null });
  }

  const customerCount = await User.countDocuments({ panelOwnerId: userId });

  return NextResponse.json({ success: true, panelOwner: user.panelOwner, customerCount });
}

// Slug is deliberately NOT editable here - it's a public URL
// (/shop/[slug]) that the panel owner's own customers may have already
// bookmarked or been given; changing it after approval would break
// those links silently.
export async function PATCH(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId);
  if (!user?.panelOwner?.slug) {
    return NextResponse.json({ success: false, error: 'You do not have a panel yet.' }, { status: 400 });
  }

  const { displayName, logoUrl, accentColor, contactLink, markups } = await request.json();

  if (displayName !== undefined) {
    if (!displayName.trim()) return NextResponse.json({ success: false, error: 'Display name cannot be empty' }, { status: 400 });
    user.panelOwner.displayName = displayName.trim();
  }
  if (logoUrl !== undefined) {
    if (logoUrl) {
      const isImageDataUri = /^data:image\/(png|jpe?g|webp|gif);base64,/.test(logoUrl);
      const approxBytes = (logoUrl.length * 3) / 4;
      if (!isImageDataUri) return NextResponse.json({ success: false, error: 'Logo must be an image' }, { status: 400 });
      if (approxBytes > 2 * 1024 * 1024) return NextResponse.json({ success: false, error: 'Logo must be under 2MB' }, { status: 400 });
    }
    user.panelOwner.logoUrl = logoUrl;
  }
  if (accentColor !== undefined && /^#[0-9a-fA-F]{6}$/.test(accentColor)) {
    user.panelOwner.accentColor = accentColor;
  }
  if (contactLink !== undefined) {
    const trimmed = String(contactLink).trim();
    // Empty is fine (clears it, falls back to the built-in support chat
    // only). Otherwise must be a real link scheme - blocks javascript:
    // and similar, which would be a stored XSS risk the moment another
    // customer clicks it on the panel's own landing page.
    if (trimmed && !/^(https?:|mailto:|tel:)/i.test(trimmed)) {
      return NextResponse.json(
        { success: false, error: 'Contact link must start with https://, mailto:, or tel:' },
        { status: 400 }
      );
    }
    user.panelOwner.contactLink = trimmed;
  }
  if (markups !== undefined) {
    const numbersMarkup = parseFloat(markups.numbers);
    const smmMarkup = parseFloat(markups.smm);
    const catalogMarkup = parseFloat(markups.catalog);
    const accountsMarkup = parseFloat(markups.accounts);
    const logsMarkup = parseFloat(markups.logs);
    const premiumMarkup = parseFloat(markups.premium);
    if (!isNaN(numbersMarkup) && numbersMarkup >= 0 && numbersMarkup <= 200) user.panelOwner.markups.numbers = numbersMarkup;
    if (!isNaN(smmMarkup) && smmMarkup >= 0 && smmMarkup <= 200) user.panelOwner.markups.smm = smmMarkup;
    if (!isNaN(catalogMarkup) && catalogMarkup >= 0 && catalogMarkup <= 200) user.panelOwner.markups.catalog = catalogMarkup;
    if (!isNaN(accountsMarkup) && accountsMarkup >= 0 && accountsMarkup <= 200) user.panelOwner.markups.accounts = accountsMarkup;
    if (!isNaN(logsMarkup) && logsMarkup >= 0 && logsMarkup <= 200) user.panelOwner.markups.logs = logsMarkup;
    if (!isNaN(premiumMarkup) && premiumMarkup >= 0 && premiumMarkup <= 200) user.panelOwner.markups.premium = premiumMarkup;
  }

  await user.save();
  return NextResponse.json({ success: true, panelOwner: user.panelOwner });
}
