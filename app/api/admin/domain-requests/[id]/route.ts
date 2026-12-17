import { NextResponse } from 'next/server';
import { verifyAdmin } from '@/lib/adminAuth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

// action:
//   'quote'   - set the fee (based on what this specific domain costs)
//               and an optional note - moves 'requested' -> 'quoted'
//   'reject'  - decline the request (e.g. domain unavailable, unreasonable
//               ask) - moves back to 'rejected', they can request a
//               different domain afterward
//   'connect' - YOU have manually connected the domain in Vercel and
//               given the customer DNS instructions outside this app -
//               this marks it 'connected', which is what
//               middleware.ts checks to start routing that domain's
//               traffic to their panel. Only valid from 'paid'.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  await dbConnect();
  const { id } = await params;
  const { action, fee, note } = await request.json();

  // Explicit allow-list instead of { $ne: 'none' } - same fix already
  // applied to the list route (app/api/admin/domain-requests/route.ts) -
  // $ne alone also matches documents where the field is entirely absent
  // (true for every user who's never touched Child Panel at all), which
  // would let this route incorrectly match a completely unrelated user
  // if it were ever called with a manipulated id.
  const user = await User.findOne({
    _id: id,
    'panelOwner.customDomainStatus': { $in: ['requested', 'quoted', 'paid', 'connected', 'rejected'] },
  });
  if (!user?.panelOwner) return NextResponse.json({ success: false, error: 'Domain request not found' }, { status: 404 });

  if (action === 'quote') {
    const numericFee = parseFloat(String(fee));
    if (isNaN(numericFee) || numericFee <= 0) {
      return NextResponse.json({ success: false, error: 'Please enter a valid fee amount' }, { status: 400 });
    }
    if (user.panelOwner.customDomainStatus !== 'requested') {
      return NextResponse.json({ success: false, error: 'Only a newly-requested domain can be quoted' }, { status: 400 });
    }
    user.panelOwner.customDomainFee = numericFee;
    user.panelOwner.customDomainNote = note || '';
    user.panelOwner.customDomainStatus = 'quoted';
  } else if (action === 'reject') {
    user.panelOwner.customDomainStatus = 'rejected';
    user.panelOwner.customDomainNote = note || '';
  } else if (action === 'connect') {
    if (user.panelOwner.customDomainStatus !== 'paid') {
      return NextResponse.json({ success: false, error: 'The domain fee must be paid before marking it connected' }, { status: 400 });
    }
    user.panelOwner.customDomainStatus = 'connected';
    user.panelOwner.customDomainNote = note || user.panelOwner.customDomainNote;
  } else {
    return NextResponse.json({ success: false, error: 'action must be "quote", "reject", or "connect"' }, { status: 400 });
  }

  await user.save();
  return NextResponse.json({ success: true, panelOwner: user.panelOwner });
}
