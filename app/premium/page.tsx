'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

interface Option { id: string; label: string; price: number | null }
interface Product {
  id: string;
  app: string;
  icon: string;
  kind: 'premium' | 'coins';
  title: string;
  description: string;
  recipientLabel: string;
  recipientPlaceholder: string;
  recipientHelp: string;
  deliveryTime: string;
  quoteOnly: boolean;
  options: Option[];
}
interface Order {
  id: string;
  title: string;
  icon: string;
  option: string;
  recipient: string;
  amount: number;
  status: 'pending' | 'success' | 'refunded' | 'failed';
  message: string;
  createdAt: string;
}

const monthsOf = (label: string) => {
  const m = label.match(/(\d+)\s*month/i);
  return m ? Number(m[1]) : 0;
};
const isTelegramUser = (p: Product | null) => !!p && /telegram/i.test(p.app) && /username/i.test(p.recipientLabel);
const naira = (n: number) => `₦${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Processing', cls: 'bg-amber-100 text-amber-700' },
  success: { label: 'Delivered', cls: 'bg-green-100 text-green-700' },
  refunded: { label: 'Refunded', cls: 'bg-gray-100 text-gray-600' },
  failed: { label: 'Failed', cls: 'bg-red-100 text-red-700' },
};

export default function PremiumPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [tab, setTab] = useState<'all' | 'premium' | 'coins'>('all');
  const [search, setSearch] = useState('');
  const [productId, setProductId] = useState<string | null>(null);
  const [optionId, setOptionId] = useState<string | null>(null);
  const [recipient, setRecipient] = useState('');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; ticket?: string } | null>(null);
  const [verify, setVerify] = useState<{ state: 'idle' | 'checking' | 'ok' | 'bad'; name?: string; error?: string }>({ state: 'idle' });

  const token = () => (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
  const headers = (): Record<string, string> => {
    const t = token();
    return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
  };

  const loadOrders = () => {
    if (!token()) return;
    fetch('/api/premium/orders', { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => d.success && setOrders(d.orders))
      .catch(() => {});
    fetch('/api/wallet/balance', { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => typeof d.balance === 'number' && setBalance(d.balance))
      .catch(() => {});
  };

  useEffect(() => {
    fetch('/api/premium/products', { headers: headers() })
      .then((r) => r.json())
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]));
    loadOrders();
  }, []);

  // "Order again" deep link: /premium?product=<id>&option=<id>
  useEffect(() => {
    if (!products?.length || productId) return;
    const sp = new URLSearchParams(window.location.search);
    const pid = sp.get('product');
    const p = pid ? products.find((x) => x.id === pid) : null;
    if (!p) return;
    pick(p);
    const oid = sp.get('option');
    if (oid && p.options.some((o) => o.id === oid)) setOptionId(oid);
  }, [products]);

  const product = products?.find((p) => p.id === productId) || null;
  const option = product?.options.find((o) => o.id === optionId) || null;

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (products || []).filter(
      (p) => (tab === 'all' || p.kind === tab) && (!q || p.title.toLowerCase().includes(q) || p.app.toLowerCase().includes(q)),
    );
  }, [products, tab, search]);

  const pick = (p: Product) => {
    setProductId(p.id);
    setOptionId(p.options[0]?.id || null);
    setRecipient('');
    setNote('');
    setMsg(null);
    setVerify({ state: 'idle' });
    setTimeout(() => document.getElementById('order-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const runVerify = async () => {
    const u = recipient.trim();
    if (!u) return;
    setVerify({ state: 'checking' });
    try {
      const r = await fetch(`/api/premium/verify-telegram?username=${encodeURIComponent(u)}`);
      const d = await r.json();
      if (d.success) {
        setRecipient(`@${d.username}`);
        setVerify({ state: 'ok', name: d.name });
      } else setVerify({ state: 'bad', error: d.error });
    } catch {
      setVerify({ state: 'bad', error: 'Could not check right now - you can still continue.' });
    }
  };

  const requestQuote = async () => {
    if (!product) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/premium/quote', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ productId: product.id, optionId: option?.id, recipient, note }),
      });
      const d = await r.json();
      if (d.success) {
        setMsg({ ok: true, text: "Request sent! We'll reply with a price in your Support tickets shortly.", ticket: d.ticketId });
        setRecipient('');
        setNote('');
      } else setMsg({ ok: false, text: d.error || 'Could not send request' });
    } catch {
      setMsg({ ok: false, text: 'Network error - try again.' });
    }
    setBusy(false);
  };

  const pay = async () => {
    if (!product || !option) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/premium/order', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ productId: product.id, optionId: option.id, recipient, note }),
      });
      const d = await r.json();
      if (d.success) {
        setMsg({ ok: true, text: `Order placed! We're processing your ${product.title} now. You'll get a notification when it's delivered.` });
        setConfirming(false);
        setRecipient('');
        setNote('');
        if (typeof d.newBalance === 'number') setBalance(d.newBalance);
        loadOrders();
      } else {
        setMsg({ ok: false, text: d.error || 'Order failed' });
        setConfirming(false);
      }
    } catch {
      setMsg({ ok: false, text: 'Network error - try again.' });
      setConfirming(false);
    }
    setBusy(false);
  };

  const short = balance !== null && option && option.price !== null ? balance < option.price : false;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 w-full max-w-3xl mx-auto">
          <div className="flex items-start gap-3 mb-5">
            <span className="w-11 h-11 rounded-xl bg-[color-mix(in_srgb,var(--primary)_15%,transparent)] flex items-center justify-center text-xl shrink-0">👑</span>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800">Premium &amp; Coins</h1>
              <p className="text-sm text-gray-500">Telegram Premium, coins and game top-ups - delivered to the account you enter.</p>
            </div>
          </div>

          <div className="rounded-2xl p-5 mb-5 text-white bg-gradient-to-br from-[var(--primary)] to-indigo-700 shadow-lg">
            <div className="flex items-center justify-between">
              <p className="text-xs text-white/80">Wallet balance</p>
              <Link href="/orders" className="text-xs text-white/80">🕘 History</Link>
            </div>
            <div className="flex items-center justify-between gap-3 mt-1">
              <p className="text-3xl font-extrabold">{balance === null ? '…' : naira(balance)}</p>
              <Link href="/fund" className="text-sm font-bold px-4 py-2 rounded-xl bg-white text-[var(--primary)] shadow">+ Add money</Link>
            </div>
          </div>

          <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar">
            {([
              ['all', 'All'],
              ['premium', '💎 Premium'],
              ['coins', '🪙 Coins'],
            ] as const).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`text-xs font-semibold px-3.5 py-1.5 rounded-full border whitespace-nowrap ${tab === k ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'bg-white text-gray-600 border-gray-200'}`}
              >
                {l}
              </button>
            ))}
          </div>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍  Search apps…" className="input-field text-sm mb-4" />

          {products === null ? (
            <p className="text-gray-500 text-sm py-8 text-center">Loading…</p>
          ) : shown.length === 0 ? (
            <p className="text-gray-500 text-sm py-8 text-center">{products.length ? 'No apps match.' : 'Coming soon - check back shortly.'}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              {shown.map((p) => {
                const priced = p.options.map((o) => o.price).filter((x): x is number => x !== null);
                const on = p.id === productId;
                return (
                  <button
                    key={p.id}
                    onClick={() => pick(p)}
                    className={`card p-3.5 text-left transition-all rounded-2xl ${on ? 'ring-2 ring-[var(--primary)]' : 'hover:shadow-md'}`}
                  >
                    <span className="w-10 h-10 rounded-xl bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] flex items-center justify-center text-xl">{p.icon}</span>
                    <p className="text-sm font-bold text-gray-800 mt-2 leading-tight">{p.title}</p>
                    <p className={`text-[11px] mt-1 font-semibold ${p.quoteOnly ? 'text-amber-600' : 'text-[var(--primary)]'}`}>
                      {p.quoteOnly || !priced.length ? 'Price on request' : `from ${naira(Math.min(...priced))}`}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {msg && (
            <div className={`mb-4 p-3 rounded-xl text-sm ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
              {msg.text}
              {msg.ticket && (
                <Link href="/support" className="block mt-1 font-semibold underline">Open my tickets →</Link>
              )}
            </div>
          )}

          {product && (
            <div id="order-form" className="card rounded-2xl p-5 mb-8 scroll-mt-20">
              <div className="flex items-start gap-3 mb-5">
                <span className="w-11 h-11 rounded-xl bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] flex items-center justify-center text-2xl shrink-0">{product.icon}</span>
                <div>
                  <h2 className="font-bold text-gray-800">{product.title}</h2>
                  {product.description && <p className="text-xs text-gray-500">{product.description}</p>}
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-2 mb-2">
                <p className="text-xs font-bold tracking-wide text-gray-700 uppercase">1. {isTelegramUser(product) ? 'Verify recipient username' : `Recipient ${product.recipientLabel.toLowerCase()}`}</p>
                {isTelegramUser(product) && <span className="text-[11px] text-gray-400">Confirmation required</span>}
              </div>
              <input
                value={recipient}
                onChange={(e) => {
                  setRecipient(e.target.value);
                  if (verify.state !== 'idle') setVerify({ state: 'idle' });
                }}
                placeholder={isTelegramUser(product) ? '@ Enter Telegram username' : product.recipientPlaceholder}
                autoComplete="off"
                className="input-field text-sm"
              />
              {isTelegramUser(product) && (
                <button
                  onClick={runVerify}
                  disabled={recipient.trim().length < 3 || verify.state === 'checking'}
                  className="w-full mt-2 py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {verify.state === 'checking' ? 'Checking…' : '🔍 Verify Username'}
                </button>
              )}
              {verify.state === 'ok' && <p className="text-xs text-green-600 mt-1.5">✓ Found: <b>{verify.name}</b> - make sure this is the right person.</p>}
              {verify.state === 'bad' && <p className="text-xs text-red-600 mt-1.5">{verify.error}</p>}
              <p className="text-[11px] text-amber-700 mt-1.5">
                {product.recipientHelp ? `${product.recipientHelp} ` : ''}Delivery to the wrong account can&apos;t be reversed.
              </p>

              <p className="text-xs font-bold tracking-wide text-gray-700 uppercase mt-5 mb-2">2. Choose {product.kind === 'coins' ? 'amount' : 'duration'}</p>
              <div className="space-y-2.5">
                {product.options.map((o, i) => {
                  const sel = optionId === o.id;
                  const months = monthsOf(o.label);
                  const n = product.options.length;
                  const badge = n >= 3 && !product.quoteOnly ? (i === n - 1 ? 'BEST VALUE' : i === Math.floor(n / 2) ? 'POPULAR' : null) : null;
                  return (
                    <button
                      key={o.id}
                      onClick={() => setOptionId(o.id)}
                      className={`w-full text-left rounded-2xl border p-4 transition-colors ${
                        sel ? 'border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_10%,transparent)]' : 'border-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-gray-800">{product.kind === 'coins' ? '🪙' : '👑'} {o.label}</span>
                        {badge && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badge === 'BEST VALUE' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>{badge}</span>
                        )}
                      </div>
                      {o.price !== null ? (
                        <>
                          <p className="text-2xl font-extrabold text-gray-800 mt-1.5">{naira(o.price)}</p>
                          {months > 1 && <p className="text-xs text-gray-500">~{naira(Math.round((o.price / months) * 100) / 100)} / month</p>}
                        </>
                      ) : (
                        <p className="text-xs text-amber-600 font-semibold mt-1">Price on request</p>
                      )}
                    </button>
                  );
                })}
              </div>

              <label className="block text-xs font-semibold text-gray-600 mt-4 mb-1">Note (optional)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything we should know" className="input-field text-sm" maxLength={300} />
              <p className="text-[11px] text-gray-400 mt-1">🔒 Never share your password. We will never ask for it.</p>

              <div className="rounded-2xl border border-gray-200 p-4 mt-5">
                <p className="text-sm text-gray-600">
                  Recipient:{' '}
                  <b className="text-gray-800">{recipient.trim() ? (verify.state === 'ok' ? `${recipient} ✓` : recipient) : isTelegramUser(product) ? 'Not verified yet' : 'Not entered'}</b>
                  {option && (
                    <>
                      {' '}• Plan: <b className="text-gray-800">{option.label}</b>
                    </>
                  )}
                </p>
                {option?.price != null && (
                  <p className="text-sm text-gray-600 mt-0.5">
                    Total Charge: <b className="text-gray-800">{naira(option.price)}</b>
                  </p>
                )}
                {product.quoteOnly || option?.price == null ? (
                  <button onClick={requestQuote} disabled={busy || recipient.trim().length < 2} className="w-full mt-3 py-3 rounded-xl bg-[var(--primary)] text-white font-bold disabled:opacity-50">
                    {busy ? 'Sending…' : '💬 Request price'}
                  </button>
                ) : short ? (
                  <Link href="/fund" className="w-full mt-3 py-3 rounded-xl bg-amber-400 text-gray-900 font-bold flex items-center justify-center gap-2">
                    💳 Insufficient Balance - Add Funds
                  </Link>
                ) : (
                  <button
                    onClick={() => setConfirming(true)}
                    disabled={recipient.trim().length < 2 || busy || (isTelegramUser(product) && verify.state === 'bad')}
                    className="w-full mt-3 py-3 rounded-xl bg-[var(--primary)] text-white font-bold disabled:opacity-50"
                  >
                    Pay {option ? naira(option.price as number) : ''}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-gray-500 mt-3 text-center">
                {product.quoteOnly ? 'We reply in your Support tickets with a price, usually within minutes.' : '🛡 Automatic refund guarantee: if we cannot complete delivery for any reason, your wallet is credited back.'}
              </p>
              {product.deliveryTime && !product.quoteOnly && <p className="text-[11px] text-gray-400 mt-1 text-center">⏱ {product.deliveryTime}</p>}
            </div>
          )}

          <div className="mb-10">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-gray-800">Recent orders ({orders.length})</h2>
              <button onClick={loadOrders} className="text-xs font-semibold text-gray-500 border border-gray-200 rounded-lg px-2.5 py-1">↻ Refresh</button>
            </div>
            {orders.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6 card rounded-2xl">No Premium orders yet.</p>
            ) : (
              <div className="space-y-2">
                {orders.map((o) => {
                  const st = STATUS[o.status] || STATUS.pending;
                  return (
                    <div key={o.id} className="card rounded-2xl p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-800">{o.icon} {o.title} - {o.option}</p>
                          <p className="text-[11px] text-gray-500 truncate">To {o.recipient} · {naira(o.amount)} · {new Date(o.createdAt).toLocaleString()}</p>
                        </div>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${st.cls}`}>{st.label}</span>
                      </div>
                      {o.message && <p className="text-xs text-gray-600 mt-1.5 bg-gray-50 rounded p-2">{o.message}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      {confirming && product && option && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm">
            <h3 className="font-bold text-gray-800 mb-3">Confirm your order</h3>
            <div className="text-sm space-y-1.5 mb-4">
              <p className="flex justify-between gap-2"><span className="text-gray-500">Item</span><b className="text-right">{product.title} - {option.label}</b></p>
              <p className="flex justify-between gap-2"><span className="text-gray-500">{product.recipientLabel}</span><b className="text-right break-all">{recipient}</b></p>
              <p className="flex justify-between gap-2"><span className="text-gray-500">Total</span><b>{naira(option.price)}</b></p>
            </div>
            <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg p-2 mb-4">Make sure the {product.recipientLabel.toLowerCase()} is correct.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirming(false)} className="flex-1 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-semibold">Back</button>
              <button onClick={pay} disabled={busy} className="flex-1 btn-primary text-sm disabled:opacity-50">{busy ? 'Paying…' : `Pay ${naira(option.price)}`}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
