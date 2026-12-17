import dbConnect from './mongodb';
import User from '@/models/User';
import { computeMarkup } from './pricing';

export type PanelCategory = 'numbers' | 'smm' | 'catalog' | 'accounts' | 'logs' | 'premium';

// A logged-in buyer who registered through a child panel (User.panelOwnerId
// set once at signup, permanently) sees and pays a SECOND markup layer on
// top of our own normal price, for whichever category they're buying -
// applied transparently wherever they browse, not just on the panel's own
// branded page. Returns 0/null for every ordinary customer, so this is a
// no-op unless the buyer actually belongs to a panel.
export async function getPanelMarkup(
  userId: string | null,
  category: PanelCategory
): Promise<{ percent: number; panelOwnerId: string | null }> {
  if (!userId) return { percent: 0, panelOwnerId: null };

  // bufferCommands is off, so a query before the connection is ready fails
  // (this caused the users.findOne() timeouts on cold starts).
  await dbConnect();
  const user = await User.findById(userId).select('panelOwnerId');
  if (!user?.panelOwnerId) return { percent: 0, panelOwnerId: null };

  const owner = await User.findById(user.panelOwnerId).select('panelOwner');
  // The panel might have been disabled/rejected after this customer
  // signed up - if so, treat them as an ordinary customer rather than
  // erroring or charging a markup that no longer has a live panel behind it.
  if (!owner?.panelOwner?.enabled) return { percent: 0, panelOwnerId: null };

  const percent = owner.panelOwner.markups?.[category] ?? 0;
  return { percent, panelOwnerId: String(user.panelOwnerId) };
}

// Applies the panel markup (if any) on top of an already-computed store
// price - used identically by both the pricing-display routes and the
// purchase routes, so what a panel customer is shown always exactly
// matches what they're actually charged.
export function applyPanelMarkup(storePrice: number, panelPercent: number): number {
  return panelPercent > 0 ? computeMarkup(storePrice, panelPercent) : storePrice;
}
