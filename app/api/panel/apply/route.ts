import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';
import Transaction from '@/models/Transaction';
import { getPanelActivationFee } from '@/lib/panelFee';

export const dynamic = 'force-dynamic';

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$/;
// Reserved so a panel slug can never collide with a real site route or
// look like an official page (e.g. /shop/admin, /shop/support).
const RESERVED_SLUGS = new Set([
  'admin', 'api', 'support', 'help', 'about', 'terms', 'privacy', 'login', 'register',
  'dashboard', 'settings', 'cart', 'fund', 'orders', 'catalog', 'marketplace', 'sell',
  'blog', 'bestplug', 'official', 'staff', 'team', 'contact',
]);

export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId);
  if (!user) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
  if (user.suspended) {
    return NextResponse.json({ success: false, error: 'Your account is suspended. Contact support.' }, { status: 403 });
  }
  if (user.panelOwner?.slug) {
    return NextResponse.json({ success: false, error: 'You already have a panel application on file.' }, { status: 400 });
  }

  const { slug, displayName, logoUrl, accentColor } = await request.json();

  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!SLUG_RE.test(cleanSlug)) {
    return NextResponse.json(
      { success: false, error: 'Slug must be 3-30 characters, lowercase letters/numbers/hyphens only, and cannot start or end with a hyphen.' },
      { status: 400 }
    );
  }
  if (RESERVED_SLUGS.has(cleanSlug)) {
    return NextResponse.json({ success: false, error: 'That name is reserved - please choose another.' }, { status: 400 });
  }
  if (!displayName?.trim()) {
    return NextResponse.json({ success: false, error: 'A display name is required.' }, { status: 400 });
  }

  const slugTaken = await User.exists({ 'panelOwner.slug': cleanSlug });
  if (slugTaken) {
    return NextResponse.json({ success: false, error: 'That name is already taken - please choose another.' }, { status: 400 });
  }

  let cleanLogoUrl = '';
  if (logoUrl) {
    const isImageDataUri = /^data:image\/(png|jpe?g|webp|gif);base64,/.test(logoUrl);
    const approxBytes = (logoUrl.length * 3) / 4;
    if (!isImageDataUri) {
      return NextResponse.json({ success: false, error: 'Logo must be an image' }, { status: 400 });
    }
    if (approxBytes > 2 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'Logo must be under 2MB' }, { status: 400 });
    }
    cleanLogoUrl = logoUrl;
  }

  const fee = await getPanelActivationFee();
  if ((user.walletBalance || 0) < fee) {
    return NextResponse.json(
      { success: false, error: `Insufficient balance. The activation fee is ₦${fee.toLocaleString()} - please fund your wallet first.`, needFunds: true },
      { status: 400 },
    );
  }

  // Panels go live instantly once the fee is paid. The fee and the panel
  // are written in ONE atomic update, guarded on balance and on not
  // already having a panel, so a double tap can't charge twice.
  const panelOwner = {
    enabled: true,
    status: 'approved',
    slug: cleanSlug,
    displayName: displayName.trim(),
    logoUrl: cleanLogoUrl,
    accentColor: /^#[0-9a-fA-F]{6}$/.test(accentColor || '') ? accentColor : '#16a34a',
    markups: { numbers: 15, smm: 15, catalog: 15, accounts: 15, logs: 15 },
    walletBalance: 0,
  };
  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      walletBalance: { $gte: fee },
      $or: [{ 'panelOwner.slug': { $exists: false } }, { 'panelOwner.slug': null }, { 'panelOwner.slug': '' }],
    },
    { $inc: { walletBalance: -fee }, $set: { panelOwner } },
    { returnDocument: 'after' },
  );
  if (!updated) {
    return NextResponse.json(
      { success: false, error: 'Could not activate - check your balance and try again.' },
      { status: 400 },
    );
  }

  if (fee > 0) {
    try {
      await Transaction.create({
        userId: user._id,
        type: 'panel_activation',
        description: `Child panel activation - ${panelOwner.displayName}`,
        amount: fee,
        status: 'success',
        reference: `panel-activation-${user._id}`,
      });
    } catch (err: any) {
      console.error('Failed to record panel_activation transaction:', err?.message);
    }
  }

  return NextResponse.json({ success: true, panelOwner: updated.panelOwner, feeCharged: fee, newBalance: updated.walletBalance });
}
