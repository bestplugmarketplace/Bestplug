import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import PanelItemPrice from '@/models/PanelItemPrice';

// Sets (or clears, if blank) the panel owner's OWN final price for a
// specific item - shared between catalog and hstora since the shape is
// identical either way. This IS the final price their customers pay -
// no admin markup, no panel markup, nothing stacked on top, per their
// explicit request.
export async function PATCH(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ success: false, error: 'Please login' }, { status: 401 });

  await dbConnect();
  const user = await User.findById(userId).select('panelOwner');
  if (!user?.panelOwner || user.panelOwner.status !== 'approved') {
    return NextResponse.json({ success: false, error: 'Not an approved panel owner' }, { status: 403 });
  }

  const { itemType, itemId, productName, finalPrice } = await request.json();
  if (!itemType || !['catalog', 'hstora'].includes(itemType) || !itemId) {
    return NextResponse.json({ success: false, error: 'itemType and itemId are required' }, { status: 400 });
  }

  if (finalPrice === null || finalPrice === undefined || finalPrice === '') {
    await PanelItemPrice.deleteOne({ panelOwnerId: userId, itemType, itemId: String(itemId) });
    return NextResponse.json({ success: true, finalPrice: null });
  }

  const numericPrice = parseFloat(String(finalPrice));
  if (isNaN(numericPrice) || numericPrice <= 0) {
    return NextResponse.json({ success: false, error: 'Enter a positive number, or leave blank to remove your price' }, { status: 400 });
  }

  await PanelItemPrice.findOneAndUpdate(
    { panelOwnerId: userId, itemType, itemId: String(itemId) },
    { panelOwnerId: userId, itemType, itemId: String(itemId), productName: productName || 'Unknown product', finalPrice: numericPrice },
    { upsert: true }
  );

  return NextResponse.json({ success: true, finalPrice: numericPrice });
}
