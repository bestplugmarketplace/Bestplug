'use client';
import { useEffect, useState } from 'react';

interface Opt { _id?: string; label: string; price: number | string; active: boolean }
interface Product {
  _id: string;
  app: string;
  icon: string;
  kind: 'premium' | 'coins';
  title: string;
  description?: string;
  recipientLabel: string;
  recipientPlaceholder?: string;
  recipientHelp?: string;
  deliveryTime?: string;
  options: Opt[];
  quoteOnly?: boolean;
  active: boolean;
  sort: number;
}
interface Order {
  id: string;
  customer: { name: string; email: string } | null;
  title: string;
  icon: string;
  option: string;
  recipientLabel: string;
  recipient: string;
  note: string;
  amount: number;
  viaPanel: boolean;
  status: string;
  message: string;
  createdAt: string;
}

const naira = (n: number) => `₦${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const BLANK: Omit<Product, '_id'> = {
  app: '', icon: '💎', kind: 'premium', title: '', description: '', recipientLabel: 'Username', recipientPlaceholder: '', recipientHelp: '',
  deliveryTime: 'Usually within 30 minutes', options: [{ label: '', price: '', active: true }], quoteOnly: false, active: true, sort: 100,
};

export default function AdminPremiumPage() {
  const [view, setView] = useState<'orders' | 'products'>('orders');
  const [status, setStatus] = useState<'pending' | 'success' | 'refunded'>('pending');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<(Omit<Product, '_id'> & { _id?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [copied, setCopied] = useState('');

  const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` });
  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(''), 2500);
  };

  const loadOrders = () => {
    setOrders(null);
    fetch(`/api/admin/premium/orders?status=${status}`, { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setOrders(d.orders || []))
      .catch(() => setOrders([]));
  };
  const loadProducts = () =>
    fetch('/api/admin/premium/products', { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]));

  useEffect(() => {
    loadOrders();
  }, [status]);
  useEffect(() => {
    loadProducts();
  }, []);

  const act = async (o: Order, action: 'deliver' | 'refund') => {
    const message =
      action === 'deliver'
        ? window.prompt('Delivered! Optional message to the customer:', `${o.option} sent to ${o.recipient}.`)
        : window.prompt(`Refund ${naira(o.amount)} to the customer? Reason (shown to them):`, 'We could not complete this order.');
    if (message === null) return;
    setBusy(true);
    const r = await fetch(`/api/admin/premium/orders/${o.id}`, { method: 'PATCH', headers: headers(), body: JSON.stringify({ action, message }) });
    const d = await r.json().catch(() => ({}));
    flash(d.success ? (action === 'deliver' ? 'Marked delivered' : 'Refunded') : d.error || 'Failed');
    setBusy(false);
    loadOrders();
  };

  const seed = async () => {
    setBusy(true);
    const r = await fetch('/api/admin/premium/seed', { method: 'POST', headers: headers() });
    const d = await r.json().catch(() => ({}));
    flash(d.success ? `Added ${d.added} apps - set prices to put them on sale` : 'Failed');
    setBusy(false);
    loadProducts();
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    const { _id, ...body } = editing;
    const r = await fetch(_id ? `/api/admin/premium/products/${_id}` : '/api/admin/premium/products', {
      method: _id ? 'PATCH' : 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (d.success) {
      setEditing(null);
      flash('Saved');
      loadProducts();
    } else flash(d.error || 'Save failed');
  };

  const remove = async (p: Product) => {
    if (!window.confirm(`Delete ${p.title}? Past orders are kept.`)) return;
    await fetch(`/api/admin/premium/products/${p._id}`, { method: 'DELETE', headers: headers() });
    loadProducts();
  };

  const toggleActive = async (p: Product) => {
    await fetch(`/api/admin/premium/products/${p._id}`, { method: 'PATCH', headers: headers(), body: JSON.stringify({ active: !p.active }) });
    loadProducts();
  };

  const copy = (t: string) => {
    navigator.clipboard.writeText(t).catch(() => {});
    setCopied(t);
    setTimeout(() => setCopied(''), 1200);
  };

  const setOpt = (i: number, patch: Partial<Opt>) =>
    editing && setEditing({ ...editing, options: editing.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) });

  return (
    <div className="pb-24">
      <h1 className="text-2xl font-bold text-gray-800 mb-1">Premium &amp; Coins</h1>
      <p className="text-gray-500 text-sm mb-4">Deliver orders by hand, then mark them done. Refunds go straight back to the customer&apos;s wallet.</p>

      <div className="flex rounded-lg border border-gray-200 overflow-hidden w-fit mb-5">
        {(['orders', 'products'] as const).map((v) => (
          <button key={v} onClick={() => setView(v)} className={`px-4 py-2 text-sm font-semibold capitalize ${view === v ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-600'}`}>
            {v}
          </button>
        ))}
      </div>

      {view === 'orders' ? (
        <>
          <div className="flex gap-2 mb-4">
            {([
              ['pending', 'To deliver'],
              ['success', 'Delivered'],
              ['refunded', 'Refunded'],
            ] as const).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setStatus(k)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${status === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200'}`}
              >
                {l}
              </button>
            ))}
          </div>
          {orders === null ? (
            <p className="text-gray-500 text-sm">Loading…</p>
          ) : orders.length === 0 ? (
            <p className="text-gray-500 text-sm">{status === 'pending' ? '🎉 Nothing waiting.' : 'None yet.'}</p>
          ) : (
            <div className="space-y-3">
              {orders.map((o) => (
                <div key={o.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800">{o.icon} {o.title} - {o.option}</p>
                      <p className="text-xs text-gray-500">
                        {naira(o.amount)} · {new Date(o.createdAt).toLocaleString()} · {o.customer?.email || 'unknown'}
                        {o.viaPanel ? ' · via child panel' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 bg-gray-50 rounded-lg p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-gray-500">{o.recipientLabel}</p>
                      <p className="text-sm font-mono font-semibold text-gray-800 break-all">{o.recipient}</p>
                    </div>
                    <button onClick={() => copy(o.recipient)} className="text-xs font-semibold text-[var(--primary)] shrink-0">
                      {copied === o.recipient ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  {o.note && <p className="text-xs text-gray-600 mt-2">📝 {o.note}</p>}
                  {o.message && <p className="text-xs text-gray-500 mt-2">Message: {o.message}</p>}
                  {o.status === 'pending' && (
                    <div className="flex gap-2 mt-3">
                      <button onClick={() => act(o, 'refund')} disabled={busy} className="flex-1 py-2 rounded-lg border border-red-200 text-red-600 text-sm font-semibold disabled:opacity-50">
                        Refund
                      </button>
                      <button onClick={() => act(o, 'deliver')} disabled={busy} className="flex-1 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold disabled:opacity-50">
                        Mark delivered
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            <button onClick={() => setEditing({ ...BLANK, options: [{ label: '', price: '', active: true }] })} className="btn-primary text-sm px-4">
              + New product
            </button>
            <button onClick={seed} disabled={busy} className="text-sm font-semibold px-4 py-2 rounded-lg border border-gray-200 text-gray-700 disabled:opacity-50">
              Add starter apps
            </button>
          </div>
          <p className="text-xs text-gray-500 mb-3">Options with a price of 0 are hidden from customers. Prices here are your price - child panels add their own markup on top.</p>
          {products === null ? (
            <p className="text-gray-500 text-sm">Loading…</p>
          ) : products.length === 0 ? (
            <p className="text-gray-500 text-sm">No products yet. Tap &quot;Add starter apps&quot; to load Telegram, TikTok, Discord and game top-ups.</p>
          ) : (
            <div className="space-y-2">
              {products.map((p) => {
                const live = p.quoteOnly ? p.options.length : p.options.filter((o) => o.active && Number(o.price) > 0).length;
                return (
                  <div key={p._id} className={`card p-3 flex items-center justify-between gap-3 ${p.active ? '' : 'opacity-60'}`}>
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800 truncate">{p.icon} {p.title}</p>
                      <p className="text-xs text-gray-500">
                        {p.kind === 'coins' ? 'Coins' : 'Premium'} · {p.quoteOnly ? 'price on request' : `${live}/${p.options.length} on sale`}{!p.active ? ' · hidden' : ''}
                        {p.active && live === 0 ? ' · set prices to show it' : ''}
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button onClick={() => toggleActive(p)} className="text-xs px-2 py-1.5 rounded border border-gray-200 text-gray-600">{p.active ? 'Hide' : 'Show'}</button>
                      <button onClick={() => setEditing({ ...p, options: p.options.map((o) => ({ ...o })) })} className="text-xs px-2 py-1.5 rounded bg-gray-900 text-white">Edit</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4">
          <div className="bg-white rounded-2xl p-5 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-gray-800 mb-3">{editing._id ? 'Edit product' : 'New product'}</h3>
            <div className="grid grid-cols-[64px_1fr] gap-2 mb-2">
              <input value={editing.icon} onChange={(e) => setEditing({ ...editing, icon: e.target.value })} className="input-field text-center text-xl" maxLength={8} />
              <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Title (e.g. Telegram Premium)" className="input-field text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input value={editing.app} onChange={(e) => setEditing({ ...editing, app: e.target.value })} placeholder="App (e.g. Telegram)" className="input-field text-sm" />
              <select value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as 'premium' | 'coins' })} className="input-field text-sm">
                <option value="premium">Premium</option>
                <option value="coins">Coins</option>
              </select>
            </div>
            <input value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} placeholder="Short description" className="input-field text-sm mb-2" />
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input value={editing.recipientLabel} onChange={(e) => setEditing({ ...editing, recipientLabel: e.target.value })} placeholder="What to ask for (e.g. Player ID)" className="input-field text-sm" />
              <input value={editing.recipientPlaceholder || ''} onChange={(e) => setEditing({ ...editing, recipientPlaceholder: e.target.value })} placeholder="Example (e.g. @username)" className="input-field text-sm" />
            </div>
            <input value={editing.recipientHelp || ''} onChange={(e) => setEditing({ ...editing, recipientHelp: e.target.value })} placeholder="Extra hint (optional)" className="input-field text-sm mb-2" />
            <input value={editing.deliveryTime || ''} onChange={(e) => setEditing({ ...editing, deliveryTime: e.target.value })} placeholder="Delivery time (e.g. Usually within 30 minutes)" className="input-field text-sm mb-3" />

            <label className="flex items-center gap-2 text-sm text-gray-700 mb-3">
              <input type="checkbox" checked={!!editing.quoteOnly} onChange={(e) => setEditing({ ...editing, quoteOnly: e.target.checked })} className="w-4 h-4" />
              Request a price (customers open a ticket, you quote them)
            </label>
            <p className="text-xs font-semibold text-gray-600 mb-1.5">Plans / amounts{editing.quoteOnly ? '' : ' and your price (₦)'}</p>
            <div className="space-y-2 mb-2">
              {editing.options.map((o, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <input value={o.label} onChange={(e) => setOpt(i, { label: e.target.value })} placeholder="e.g. 3 months" className="input-field text-sm flex-1 min-w-0" />
                  <input type="number" value={o.price} onChange={(e) => setOpt(i, { price: e.target.value })} placeholder="₦" className="input-field text-sm w-24" min={0} />
                  <button
                    onClick={() => setEditing({ ...editing, options: editing.options.filter((_, j) => j !== i) })}
                    className="text-red-500 text-lg px-1"
                    aria-label="Remove"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button onClick={() => setEditing({ ...editing, options: [...editing.options, { label: '', price: '', active: true }] })} className="text-xs font-semibold text-[var(--primary)] mb-4">
              + Add plan
            </button>
            <div className="flex gap-2">
              {editing._id && (
                <button onClick={() => { const p = products?.find((x) => x._id === editing._id); setEditing(null); if (p) remove(p); }} className="py-2 px-3 rounded-lg border border-red-200 text-red-600 text-sm font-semibold">
                  Delete
                </button>
              )}
              <button onClick={() => setEditing(null)} className="flex-1 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-semibold">Cancel</button>
              <button onClick={save} disabled={busy} className="flex-1 btn-primary text-sm disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white text-sm px-4 py-2 rounded-full shadow-lg">{toast}</div>}
    </div>
  );
}
