// Validates admin input for a Premium & Coins product.
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export function cleanProduct(body: any, creating: boolean) {
  const data: Record<string, unknown> = {};
  if (creating || body.title !== undefined) {
    const title = str(body.title, 80);
    if (!title) return { ok: false as const, error: 'Title is required' };
    data.title = title;
  }
  if (creating || body.app !== undefined) {
    const app = str(body.app, 40);
    if (!app) return { ok: false as const, error: 'App name is required' };
    data.app = app;
  }
  if (creating) {
    data.slug =
      str(body.title, 80)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `product-${Date.now()}`;
  }
  if (body.icon !== undefined) data.icon = str(body.icon, 8) || '💎';
  if (body.kind !== undefined) data.kind = body.kind === 'coins' ? 'coins' : 'premium';
  for (const k of ['description', 'recipientPlaceholder', 'recipientHelp', 'deliveryTime']) {
    if (body[k] !== undefined) data[k] = str(body[k], 200);
  }
  if (body.recipientLabel !== undefined) data.recipientLabel = str(body.recipientLabel, 40) || 'Username';
  if (body.active !== undefined) data.active = !!body.active;
  if (body.quoteOnly !== undefined) data.quoteOnly = !!body.quoteOnly;
  if (body.sort !== undefined) data.sort = Number(body.sort) || 100;
  if (body.options !== undefined) {
    if (!Array.isArray(body.options)) return { ok: false as const, error: 'Options must be a list' };
    const opts = [];
    for (const o of body.options.slice(0, 30)) {
      const label = str(o?.label, 60);
      const price = Number(o?.price);
      if (!label) continue;
      if (!Number.isFinite(price) || price < 0 || price > 10_000_000) return { ok: false as const, error: `Bad price for "${label}"` };
      opts.push({ ...(o?._id ? { _id: o._id } : {}), label, price: Math.round(price * 100) / 100, active: o?.active !== false });
    }
    data.options = opts;
  }
  return { ok: true as const, data };
}
