import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

// Public branding lookup for the /shop/[slug] landing page - only ever
// returns anything for a panel that's actually approved+enabled, never
// exposes the owner's identity beyond their chosen display name/logo.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  await dbConnect();
  const { slug } = await params;

  const owner = await User.findOne({
    'panelOwner.slug': slug.toLowerCase(),
    'panelOwner.enabled': true,
  }).select('panelOwner.displayName panelOwner.logoUrl panelOwner.accentColor panelOwner.slug panelOwner.contactLink');

  if (!owner?.panelOwner) {
    return NextResponse.json({ success: false, error: 'Panel not found' }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    panel: {
      slug: owner.panelOwner.slug,
      displayName: owner.panelOwner.displayName,
      logoUrl: owner.panelOwner.logoUrl || null,
      accentColor: owner.panelOwner.accentColor || '#16a34a',
      contactLink: owner.panelOwner.contactLink || null,
    },
  });
}
