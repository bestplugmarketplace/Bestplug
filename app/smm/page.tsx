'use client';
import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import { SMM_AVAILABLE, SMM_UNAVAILABLE_MESSAGE } from '@/lib/smmAvailability';

const PRESET_TIERS = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];

// Maps a recognizable platform to the keywords that show up in raw
// category names from the SMM provider (e.g. "Instagram Followers
// [Real - Non Drop]" still matches "Instagram"). This is what lets
// customers filter by a platform they instantly recognize instead of
// scrolling a wall of oddly-worded provider category names.
const PLATFORMS = [
  { key: 'instagram', label: 'Instagram', icon: '📸' },
  { key: 'facebook', label: 'Facebook', icon: '📘' },
  { key: 'telegram', label: 'Telegram', icon: '✈️' },
  { key: 'twitter', label: 'X / Twitter', icon: '🐦', altKeywords: ['x '] },
  { key: 'tiktok', label: 'TikTok', icon: '🎵' },
  { key: 'youtube', label: 'YouTube', icon: '▶️' },
  { key: 'whatsapp', label: 'WhatsApp', icon: '💬' },
  { key: 'threads', label: 'Threads', icon: '🧵' },
];

function platformForCategory(category: string): string {
  const lower = (category || '').toLowerCase();
  for (const p of PLATFORMS) {
    if (lower.includes(p.key) || p.altKeywords?.some((k) => lower.includes(k))) return p.key;
  }
  return 'other';
}

function SmmInner() {
  const searchParams = useSearchParams();
  const [services, setServices] = useState<any[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [customQuantity, setCustomQuantity] = useState('');
  const [link, setLink] = useState('');
  const [dripFeed, setDripFeed] = useState(false);
  const [dripRuns, setDripRuns] = useState('');
  const [dripInterval, setDripInterval] = useState('');
  const [loading, setLoading] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState('');
  const [orderData, setOrderData] = useState<any>(null);
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [bulk, setBulk] = useState(false);
  const [bulkLinks, setBulkLinks] = useState('');
  const [bulkResults, setBulkResults] = useState<{ link: string; success: boolean; error?: string }[] | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [history, setHistory] = useState<any[] | null>(null);
  const [checking, setChecking] = useState<Record<string, any>>({});
  const [globalSearch, setGlobalSearch] = useState('');
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchServices();
  }, []);

  // Pre-select category/service if arriving from the catalog page or search
  // (e.g. /smm?category=Instagram or /smm?service=1234)
  useEffect(() => {
    const categoryParam = searchParams.get('category');
    const serviceParam = searchParams.get('service');
    // "Order again" links also carry the previous link and quantity.
    const linkParam = searchParams.get('link');
    const qtyParam = searchParams.get('qty');
    if (linkParam && !link) setLink(linkParam);
    if (qtyParam && Number(qtyParam) > 0) {
      setQuantity('custom');
      setCustomQuantity(String(Number(qtyParam)));
    }

    if (serviceParam && services.length > 0) {
      const match = services.find((s: any) => String(s.service) === String(serviceParam));
      if (match) {
        setSelectedCategory(match.category || 'Other');
        setSelectedServiceId(String(serviceParam));
        return;
      }
    }
    if (categoryParam && !selectedCategory) {
      setSelectedCategory(categoryParam);
    }
  }, [searchParams, services]);

  const authHeader = (): Record<string, string> => {
    const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    return t ? { Authorization: `Bearer ${t}` } : {};
  };
  const loadBalance = () =>
    fetch('/api/wallet/balance', { headers: authHeader(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => typeof d.balance === 'number' && setBalance(d.balance))
      .catch(() => {});
  const loadHistory = () => {
    setHistory(null);
    fetch('/api/orders', { headers: authHeader(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setHistory((d.orders || []).filter((o: any) => o.type === 'smm').slice(0, 50)))
      .catch(() => setHistory([]));
  };
  const checkStatus = async (id: string) => {
    setChecking((c) => ({ ...c, [id]: 'loading' }));
    try {
      const r = await fetch(`/api/smm/status?transactionId=${id}`, { headers: authHeader(), cache: 'no-store' });
      const d = await r.json();
      setChecking((c) => ({ ...c, [id]: d.success ? d : { error: d.error || 'Could not check' } }));
      if (d.refunded) {
        loadBalance();
        loadHistory();
      }
    } catch {
      setChecking((c) => ({ ...c, [id]: { error: 'Network error' } }));
    }
  };
  useEffect(() => {
    loadBalance();
  }, []);
  useEffect(() => {
    if (tab === 'history' && history === null) loadHistory();
  }, [tab]);

  const fetchServices = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/smm/services', token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      const data = await res.json();
      if (data.success && Array.isArray(data.services)) {
        setServices(data.services);
      }
    } catch (error) {
      console.error('Failed to fetch SMM services:', error);
    }
    setLoading(false);
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    services.forEach((s) => {
      const category = s.category || 'Other';
      if (!selectedPlatform || platformForCategory(category) === selectedPlatform) set.add(category);
    });
    return Array.from(set).sort();
  }, [services, selectedPlatform]);

  const servicesInCategory = useMemo(() => {
    if (!selectedCategory) return [];
    return services.filter((s) => (s.category || 'Other') === selectedCategory);
  }, [services, selectedCategory]);

  const selectedService = useMemo(
    () => services.find((s: any) => String(s.service) === String(selectedServiceId)) || null,
    [services, selectedServiceId]
  );

  const quantityOptions = useMemo(() => {
    if (!selectedService) return [];
    const min = parseInt(selectedService.min) || 1;
    const max = parseInt(selectedService.max) || Infinity;
    const options = PRESET_TIERS.filter((q) => q >= min && q <= max);
    if (!options.includes(min)) options.unshift(min);
    if (max !== Infinity && !options.includes(max)) options.push(max);
    return Array.from(new Set(options)).sort((a, b) => a - b);
  }, [selectedService]);

  const priceFor = (qty: number) => {
    if (!selectedService) return 0;
    return (selectedService.rate * qty) / 1000;
  };

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    setSelectedServiceId('');
    setQuantity('');
    setCustomQuantity('');
  };

  const handleServiceChange = (serviceId: string) => {
    setSelectedServiceId(serviceId);
    setQuantity('');
    setCustomQuantity('');
  };

  const effectiveQuantity = quantity === 'custom' ? parseInt(customQuantity) || 0 : parseInt(quantity) || 0;

  const [addingToCart, setAddingToCart] = useState(false);
  const [cartMsg, setCartMsg] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');

  const handleAddToCart = async () => {
    if (!selectedService || !link || !effectiveQuantity) return;
    setAddingToCart(true);
    setCartMsg('');

    const token = localStorage.getItem('token');
    if (!token) {
      setCartMsg('Please login to add to cart');
      setAddingToCart(false);
      return;
    }

    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: 'smm',
          productId: selectedService.service,
          name: selectedService.name,
          category: selectedService.category,
          unitPrice: selectedService.rate,
          quantity: effectiveQuantity,
          link,
        }),
      });
      const data = await res.json();
      setCartMsg(data.success ? 'Added to cart!' : data.error || 'Failed to add to cart');
    } catch (error: any) {
      setCartMsg('Network error: ' + error.message);
    }
    setAddingToCart(false);
  };

  const handleOrder = async () => {
    setPurchasing(true);
    setMsg('');
    setOrderData(null);

    const token = localStorage.getItem('token');
    if (!token) {
      setMsgType('error');
      setMsg('Please login to place orders');
      setPurchasing(false);
      return;
    }

    try {
      const res = await fetch('/api/smm/order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          service: selectedServiceId,
          link,
          quantity: effectiveQuantity,
          ...(dripFeed && dripRuns && dripInterval ? { runs: dripRuns, interval: dripInterval } : {}),
        })
      });
      const data = await res.json();

      if (data.success) {
        setMsgType('success');
        setMsg('Order placed successfully!');
        setOrderData(data);
        if (typeof data.newBalance === 'number') setBalance(data.newBalance);
        else loadBalance();
        setHistory(null);
      } else {
        setMsgType('error');
        setMsg(data.error || 'Order failed');
      }
    } catch (error: any) {
      setMsgType('error');
      setMsg('Network error: ' + error.message);
    }
    setPurchasing(false);
  };

  if (!SMM_AVAILABLE) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
          <Sidebar />
          <main className="flex-1 p-4 md:p-8 max-w-2xl mx-auto w-full">
            <div className="card p-8 text-center mt-8">
              <p className="text-5xl mb-4">🚧</p>
              <h1 className="text-xl font-bold text-gray-800 mb-2">SMM Services Temporarily Unavailable</h1>
              <p className="text-gray-500 mb-6">{SMM_UNAVAILABLE_MESSAGE}</p>
              <Link href="/dashboard" className="btn-primary inline-block px-6 py-2">
                Back to Dashboard
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  const bulkList = [...new Set(bulkLinks.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))].slice(0, 50);
  const canSubmit = !!selectedServiceId && (bulk ? bulkList.length > 0 : !!link) && effectiveQuantity > 0;

  const handleBulk = async () => {
    setPurchasing(true);
    setMsg('');
    setBulkResults(null);
    try {
      const r = await fetch('/api/smm/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify({ service: selectedServiceId, quantity: effectiveQuantity, links: bulkList }),
      });
      const d = await r.json();
      if (Array.isArray(d.results)) {
        setBulkResults(d.results);
        setMsgType(d.placed ? 'success' : 'error');
        setMsg(d.placed ? `${d.placed} of ${d.results.length} orders placed.` : d.results[0]?.error || 'No orders placed');
        if (d.placed) {
          setBulkLinks(d.results.filter((x: any) => !x.success).map((x: any) => x.link).join('\n'));
          setHistory(null);
        }
      } else {
        setMsgType('error');
        setMsg(d.error || 'Bulk order failed');
      }
    } catch {
      setMsgType('error');
      setMsg('Network error - try again.');
    }
    loadBalance();
    setPurchasing(false);
  };
  const total = priceFor(effectiveQuantity);
  const originalTotal = selectedService?.discountPercent
    ? (selectedService.originalRate * effectiveQuantity) / 1000
    : 0;
  const fmt = (n: number) => '₦' + n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const minQ = parseInt(selectedService?.min) || 1;
  const maxQ = parseInt(selectedService?.max) || 0;
  const outOfRange = !!selectedService && effectiveQuantity > 0 && (effectiveQuantity < minQ || (maxQ > 0 && effectiveQuantity > maxQ));
  const visibleServices = serviceSearch.trim()
    ? servicesInCategory.filter((s: any) => (s.name || '').toLowerCase().includes(serviceSearch.trim().toLowerCase()))
    : servicesInCategory;

  const resetFrom = (platform: string | null) => {
    setSelectedPlatform(platform);
    setSelectedCategory('');
    setSelectedServiceId('');
    setQuantity('');
    setCustomQuantity('');
    setServiceSearch('');
  };



  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8">
          <div className="max-w-2xl">
          <div className="flex items-start gap-3 mb-2">
            <span className="w-11 h-11 rounded-xl border border-[color-mix(in_srgb,var(--primary)_35%,transparent)] bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] flex items-center justify-center text-xl shrink-0">⚡</span>
            <div className="min-w-0">
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-800 flex items-center gap-2 flex-wrap">
                Social Media Boosting
                <span className="text-[10px] font-bold tracking-wider px-2 py-1 rounded-md bg-[var(--primary)] text-white">INSTANT</span>
              </h1>
            </div>
          </div>
          <p className="text-sm text-gray-500 mb-5">High quality followers, likes, comments and engagement across all major platforms.</p>

          <div className="card rounded-2xl p-4 mb-5 flex items-center gap-4">
            <span className="text-2xl">👛</span>
            <div className="flex-1">
              <p className="text-[10px] font-bold tracking-widest text-gray-400">BALANCE</p>
              <p className="text-xl font-extrabold text-gray-800">{balance === null ? '…' : fmt(balance)}</p>
            </div>
            <Link href="/fund" className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-bold">+ Top Up</Link>
          </div>

          <div className="flex items-center gap-2 mb-5 border-b border-gray-200 pb-4">
            <button
              onClick={() => setTab('new')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold ${tab === 'new' ? 'bg-[var(--primary)] text-white' : 'text-gray-500'}`}
            >
              ⚡ New Order
            </button>
            <button
              onClick={() => setTab('history')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold ${tab === 'history' ? 'bg-[var(--primary)] text-white' : 'text-gray-500'}`}
            >
              🕘 Orders History
            </button>
          </div>

          {tab === 'history' ? (
            <div className="space-y-3 mb-10">
              {history === null ? (
                <p className="text-sm text-gray-500 text-center py-8">Loading…</p>
              ) : history.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-8 card rounded-2xl">No boosting orders yet.</p>
              ) : (
                history.map((o: any) => {
                  const c = checking[o._id];
                  const refunded = o.status === 'refunded';
                  return (
                    <div key={o._id} className="card rounded-2xl p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-gray-800 line-clamp-2">{String(o.description || '').replace(/^SMM order:\s*/, '')}</p>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${refunded ? 'bg-gray-100 text-gray-600' : 'bg-green-100 text-green-700'}`}>
                          {refunded ? 'REFUNDED' : 'PLACED'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{fmt(o.amount)} · {new Date(o.createdAt).toLocaleString()}</p>
                      {c && c !== 'loading' && (
                        <p className={`text-xs mt-2 ${c.error ? 'text-red-600' : 'text-gray-700'}`}>
                          {c.error
                            ? c.error
                            : `Status: ${c.status}${c.startCount != null ? ` · Start: ${Number(c.startCount).toLocaleString()}` : ''}${c.remains != null ? ` · Remaining: ${Number(c.remains).toLocaleString()}` : ''}${c.refunded ? ' · Refunded to wallet ✓' : ''}`}
                        </p>
                      )}
                      {o.metadata?.serviceId && (
                        <Link
                          href={`/smm?service=${encodeURIComponent(o.metadata.serviceId)}${o.metadata.link ? `&link=${encodeURIComponent(o.metadata.link)}` : ''}${o.metadata.quantity ? `&qty=${o.metadata.quantity}` : ''}`}
                          onClick={() => setTab('new')}
                          className="mt-3 mr-2 inline-block text-xs font-semibold text-white bg-[var(--primary)] rounded-lg px-3 py-1.5"
                        >
                          ↺ Order again
                        </Link>
                      )}
                      {!refunded && (
                        <button onClick={() => checkStatus(o._id)} disabled={c === 'loading'} className="mt-3 text-xs font-semibold text-[var(--primary)] border border-[var(--primary)] rounded-lg px-3 py-1.5 disabled:opacity-50">
                          {c === 'loading' ? 'Checking…' : '↻ Check progress'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
          <div ref={formRef} className="card rounded-3xl p-4 md:p-6 space-y-5">
            {loading ? (
              <div className="space-y-4 animate-pulse">
                {[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-xl bg-gray-200" />)}
              </div>
            ) : categories.length === 0 ? (
              <p className="text-center text-gray-500 py-8">No SMM services available right now. Please try again shortly.</p>
            ) : (
              <>
                <div className="relative">
                  <input
                    type="search"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder="🔍  Search categories or services..."
                    className="input-field rounded-xl"
                  />
                  {globalSearch.trim().length >= 2 && (
                    <div className="absolute z-20 left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                      {services
                        .filter((x: any) => `${x.name} ${x.category}`.toLowerCase().includes(globalSearch.trim().toLowerCase()))
                        .slice(0, 30)
                        .map((x: any) => (
                          <button
                            key={x.service}
                            onClick={() => {
                              setSelectedCategory(x.category || 'Other');
                              handleServiceChange(String(x.service));
                              setGlobalSearch('');
                            }}
                            className="block w-full text-left px-3 py-2.5 text-sm hover:bg-gray-50 border-b border-gray-100 last:border-0"
                          >
                            <span className="block text-gray-800 line-clamp-1">{x.name}</span>
                            <span className="block text-[11px] text-gray-500">{x.category} · {fmt(x.rate)}/1000</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
                  {PLATFORMS.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => resetFrom(selectedPlatform === p.key ? null : p.key)}
                      className={`shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                        selectedPlatform === p.key ? 'border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-[var(--primary)]' : 'border-gray-200 text-gray-600'
                      }`}
                    >
                      <span>{p.icon}</span>
                      {p.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-bold tracking-widest text-gray-500 mb-2">CATEGORY</label>
                  <select value={selectedCategory} onChange={(e) => { handleCategoryChange(e.target.value); setServiceSearch(''); }} className="input-field rounded-xl">
                    <option value="">Choose a category...</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold tracking-widest text-gray-500 mb-2">SERVICE</label>
                  <select value={selectedServiceId} onChange={(e) => handleServiceChange(e.target.value)} className="input-field rounded-xl" disabled={!selectedCategory}>
                    <option value="">{selectedCategory ? 'Choose a service...' : 'Select a category first'}</option>
                    {visibleServices.map((service: any) => (
                      <option key={service.service} value={service.service}>
                        {service.name} - {fmt(service.rate)} per 1000
                      </option>
                    ))}
                  </select>
                </div>

                {selectedService && (
                  <div className="rounded-2xl border border-[color-mix(in_srgb,var(--primary)_35%,transparent)] bg-[color-mix(in_srgb,var(--primary)_6%,transparent)] p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <p className="text-xs font-bold tracking-wider text-[var(--primary)]">🛡 SERVICE DETAILS &amp; REQUIREMENTS</p>
                      <p className="text-xs font-bold text-[var(--primary)] whitespace-nowrap">ID: {selectedService.service}</p>
                    </div>
                    <ul className="text-sm text-gray-700 space-y-1">
                      {(selectedService.description
                        ? String(selectedService.description).split(/\n+/).map((l: string) => l.replace(/^[-•*\s]+/, '').trim()).filter(Boolean).slice(0, 8)
                        : ['High speed automated fulfilment.', 'Target account must be set to PUBLIC (not private).', 'Do not place duplicate orders for the same link until the first one is completed.']
                      ).map((l: string, i: number) => (
                        <li key={i}>• {l}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 pt-3 border-t border-gray-200 text-xs text-gray-500">
                      <span>Warranty: <b className="text-gray-700">{selectedService.refill ? 'Refill available' : 'No refill'}</b></span>
                      <span>Cancellation: <b className="text-gray-700">Locked once submitted</b></span>
                      {selectedService.discountPercent ? <span className="font-semibold text-green-700">{selectedService.discountPercent}% OFF</span> : null}
                    </div>
                  </div>
                )}

                <label className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-3 py-2.5 cursor-pointer">
                  <span>
                    <span className="block text-sm font-semibold text-gray-800">📋 Bulk order</span>
                    <span className="block text-[11px] text-gray-500">Same service &amp; quantity for many links (up to 50)</span>
                  </span>
                  <input type="checkbox" checked={bulk} onChange={(e) => { setBulk(e.target.checked); setBulkResults(null); }} className="w-5 h-5" />
                </label>

                {bulk ? (
                  <div>
                    <div className="flex items-baseline justify-between mb-2">
                      <label className="text-xs font-bold tracking-widest text-gray-500">LINKS - ONE PER LINE</label>
                      <span className="text-[11px] font-bold text-[var(--primary)]">{bulkList.length}/50</span>
                    </div>
                    <textarea
                      value={bulkLinks}
                      onChange={(e) => setBulkLinks(e.target.value)}
                      rows={6}
                      placeholder={'https://instagram.com/p/AAA\nhttps://instagram.com/p/BBB'}
                      className="input-field rounded-xl font-mono text-xs"
                    />
                    {bulkResults && (
                      <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100">
                        {bulkResults.map((r, i) => (
                          <p key={i} className={`text-[11px] px-2.5 py-1.5 ${r.success ? 'text-green-700' : 'text-red-600'}`}>
                            {r.success ? '✓' : '✗'} <span className="font-mono">{r.link}</span>{r.error ? ` - ${r.error}` : ''}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <label className="text-xs font-bold tracking-widest text-gray-500">TARGET LINK / URL</label>
                    <span className="text-[11px] text-gray-400">Profile or post link</span>
                  </div>
                  <input
                    type="url"
                    inputMode="url"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder="https://www.instagram.com/your_username"
                    className="input-field rounded-xl font-mono text-sm"
                  />
                </div>
                )}

                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <label className="text-xs font-bold tracking-widest text-gray-500">QUANTITY</label>
                    {selectedService && (
                      <span className="text-[11px] font-bold text-[var(--primary)]">Min: {minQ.toLocaleString()} - Max: {maxQ ? maxQ.toLocaleString() : '∞'}</span>
                    )}
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={quantity === 'custom' ? customQuantity : quantity}
                    onChange={(e) => {
                      setQuantity('custom');
                      setCustomQuantity(e.target.value);
                    }}
                    placeholder={selectedService ? `e.g. ${minQ}` : 'Select a service first'}
                    disabled={!selectedService}
                    className="input-field rounded-xl font-mono"
                    min={minQ}
                    max={maxQ || undefined}
                  />
                  {selectedService && quantityOptions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {quantityOptions.slice(0, 8).map((qty) => (
                        <button
                          key={qty}
                          onClick={() => { setQuantity(String(qty)); setCustomQuantity(''); }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            quantity === String(qty) ? 'border-[var(--primary)] text-[var(--primary)]' : 'border-gray-200 text-gray-600'
                          }`}
                        >
                          {qty.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  )}
                  {outOfRange && (
                    <p className="mt-2 text-xs font-semibold text-red-600">
                      Quantity must be between {minQ.toLocaleString()} and {maxQ ? maxQ.toLocaleString() : 'the service maximum'}.
                    </p>
                  )}
                </div>

                <div>
                  <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={dripFeed} onChange={(e) => setDripFeed(e.target.checked)} />
                    Drip-feed (spread delivery over time)
                  </label>
                  {dripFeed && (
                    <div className="flex gap-2 mt-2">
                      <input type="number" value={dripRuns} onChange={(e) => setDripRuns(e.target.value)} placeholder="Runs (e.g. 5)" className="input-field text-sm flex-1" min={2} />
                      <input type="number" value={dripInterval} onChange={(e) => setDripInterval(e.target.value)} placeholder="Minutes between runs" className="input-field text-sm flex-1" min={1} />
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-200 p-4">
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-gray-500">⏱ Average delivery time:</span>
                    <b className="text-gray-800 text-right">{selectedService?.average_time ? `${selectedService.average_time} min` : 'Starts within minutes'}</b>
                  </div>
                  <div className="flex justify-between gap-3 text-sm mt-2 pb-3 border-b border-gray-200">
                    <span className="text-gray-500">Rate per 1,000:</span>
                    <b className="text-gray-800">{selectedService ? fmt(selectedService.rate) : '-'}</b>
                  </div>
                  <div className="flex justify-between items-end gap-3 mt-3">
                    <span className="text-sm font-extrabold tracking-wider text-gray-800">TOTAL CHARGE:</span>
                    <span className="text-right">
                      {originalTotal > 0 && <span className="block text-xs line-through text-gray-400">{fmt(originalTotal)}</span>}
                      <span className="text-2xl font-extrabold font-mono text-[var(--primary)]">{fmt(effectiveQuantity ? total : 0)}</span>
                    </span>
                  </div>
                </div>

                <button
                  onClick={bulk ? handleBulk : handleOrder}
                  disabled={purchasing || !canSubmit || outOfRange}
                  className="w-full py-3.5 rounded-2xl bg-[var(--primary)] text-white font-bold disabled:opacity-50"
                >
                  {purchasing
                    ? 'Processing…'
                    : bulk
                      ? `⚡ Place ${bulkList.length || ''} orders · ${fmt(effectiveQuantity ? total * Math.max(bulkList.length, 1) : 0)}`
                      : `⚡ Submit Order · ${fmt(effectiveQuantity ? total : 0)}`}
                </button>
                {!bulk && <button onClick={handleAddToCart} disabled={addingToCart || !canSubmit || outOfRange} className="w-full py-2.5 rounded-2xl border border-gray-200 text-gray-600 text-sm font-semibold disabled:opacity-50">
                  {addingToCart ? 'Adding…' : '🛒 Add to cart instead'}
                </button>}

                {cartMsg && <div className="p-3 rounded-xl bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] text-[var(--primary)] text-sm font-semibold">{cartMsg}</div>}
                {msg && (
                  <div className={`p-3 rounded-xl text-sm font-semibold ${msgType === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{msg}</div>
                )}
                {orderData && (
                  <p className="text-xs text-gray-500">
                    Order ID: <span className="font-mono font-semibold text-gray-800">{orderData.orderId}</span> ·{' '}
                    <button onClick={() => setTab('history')} className="text-[var(--primary)] font-semibold">Track it</button>
                  </p>
                )}
              </>
            )}
          </div>
          )}
          </div>
          <div className="md:hidden h-24" />
        </main>
      </div>
    </div>
  );
}

export default function SmmPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <SmmInner />
    </Suspense>
  );
}
