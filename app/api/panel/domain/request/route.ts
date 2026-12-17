import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { getUserId } from '@/lib/auth';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

const DOMAIN_RE = /^([a-z0-9-]+\.)+[a-z]{2,}$/i;

export async function POST(request: Request) {
  await dbConnect();
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const user = await User.findById(userId);
  if (!user?.panelOwner?.slug || user.panelOwner.status !== 'approved') {
    return NextResponse.json({ success: false, error: 'You need an approved panel before requesting a custom domain.' }, { status: 400 });
  }

  const { domain } = await request.json();
  const cleanDomain = String(domain || '').trim().toLowerCase();
  if (!DOMAIN_RE.test(cleanDomain)) {
    return NextResponse.json({ success: false, error: 'Please enter a valid domain, e.g. mystore.com' }, { status: 400 });
  }

  const status = user.panelOwner.customDomainStatus;
  if (status && ['requested', 'quoted', 'paid'].includes(status)) {
    return NextResponse.json({ success: false, error: 'You already have a domain request in progress.' }, { status: 400 });
  }
  if (status === 'connected') {
    // Submitting a new request here would immediately overwrite
    // customDomain and flip the status away from 'connected' - silently
    // breaking their existing, already-working domain the moment they
    // save, since the middleware requires an exact domain match AND
    // status === 'connected' together. Changing an already-live domain
    // needs a deliberate support conversation, not a self-service
    // overwrite that can break a seller's live storefront by accident.
    return NextResponse.json(
      { success: false, error: 'You already have a connected domain. Contact support if you need to change it.' },
      { status: 400 }
    );
  }

  // Checked explicitly (not just relying on the DB's unique index) so
  // this returns a clear, specific error instead of a raw duplicate-key
  // database error if two people ever request the same domain.
  const alreadyTaken = await User.exists({
    _id: { $ne: userId },
    'panelOwner.customDomain': cleanDomain,
  });
  if (alreadyTaken) {
    return NextResponse.json({ success: false, error: 'That domain is already in use by another panel owner. Please use a different one.' }, { status: 400 });
  }

  user.panelOwner.customDomain = cleanDomain;
  user.panelOwner.customDomainStatus = 'requested';
  user.panelOwner.customDomainFee = undefined;
  user.panelOwner.customDomainNote = '';
  await user.save();

  return NextResponse.json({ success: true, panelOwner: user.panelOwner });
}
