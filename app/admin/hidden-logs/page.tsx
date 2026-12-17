'use client';
import { useEffect, useMemo, useState } from 'react';

interface Product {
  hstoraProductId: string;
  name: string;
  category: string;
  realBasePrice: number;
}
interface Rules {
  hiddenIds: string[];
  hiddenCategories: string[];
  hiddenKeywords: string[];
}
type Reason = 'product' | 'category' | 'keyword' | null;

const REASON_LABEL: Record<Exclude<Reason, null>, string> = {
  product: 'Hidden',
  category: 'Hidden by category',
  keyword: 'Hidden by keyword',
};

function reasonFor(p: Product, r: Rules): Reason {
  if (r.hiddenIds.includes(p.hstoraProductId)) return 'product';
  if (r.hiddenCategories.includes(p.category)) return 'category';
  const n = p.name.toLowerCase();
  if (r.hiddenKeywords.some((k) => k && n.includes(k.toLowerCase()))) return 'keyword';
  return null;
}

const PAGE = 100;

export default function HiddenLogsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [rules, setRules] = useState<Rules>({ hiddenIds: [], hiddenCategories: [], hiddenKeywords: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [view, setView] = useState<'all' | 'visible' | 'hidden'>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const [keywordInput, setKeywordInput] = useState('');

  const auth = () => ({ Authorization: `Bearer ${localStorage.getItem('token') || ''}` });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [pRes, rRes] = await Promise.all([
        fetch('/api/admin/hstora-pricing', { headers: auth() }),
        fetch('/api/admin/log-visibility', { headers: auth() }),
      ]);
      const [p, r] = await Promise.all([pRes.json(), rRes.json()]);
      if (!p.success || !r.success) throw new Error(p.error || r.error || 'Failed to load');
      setProducts(p.products);
      setRules(r.rules);
    } catch (e: any) {
      setError(e.message || 'Network error');
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (body: Record<string, unknown>, msg: string) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/log-visibility', {
        method: 'PATCH',
        headers: { ...auth(), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Save failed');
      setRules(data.rules);
      setToast(msg);
      setTimeout(() => setToast(''), 2500);
      return true;
    } catch (e: any) {
      setToast(e.message || 'Save failed');
      setTimeout(() => setToast(''), 3500);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const categories = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products) m.set(p.category, (m.get(p.category) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [products]);

  const withReason = useMemo(() => products.map((p) => ({ p, reason: reasonFor(p, rules) })), [products, rules]);
  const hiddenCount = withReason.filter((x) => x.reason).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withReason.filter(({ p, reason }) => {
      if (view === 'visible' && reason) return false;
      if (view === 'hidden' && !reason) return false;
      if (category !== 'all' && p.category !== category) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.hstoraProductId.includes(q)) return false;
      return true;
    });
  }, [withReason, search, category, view]);

  useEffect(() => setShown(PAGE), [search, category, view]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allFilteredSelected = filtered.length > 0 && filtered.every(({ p }) => selected.has(p.hstoraProductId));
  const toggleAllFiltered = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allFilteredSelected) filtered.forEach(({ p }) => n.delete(p.hstoraProductId));
      else filtered.forEach(({ p }) => n.add(p.hstoraProductId));
      return n;
    });

  const bulk = async (hide: boolean) => {
    const ids = [...selected];
    if (!ids.length) return;
    const ok = await save(hide ? { hideIds: ids } : { unhideIds: ids }, `${ids.length} ${hide ? 'hidden' : 'unhidden'}`);
    if (ok) setSelected(new Set());
  };

  const toggleCategory = (c: string) => {
    const has = rules.hiddenCategories.includes(c);
    const next = has ? rules.hiddenCategories.filter((x) => x !== c) : [...rules.hiddenCategories, c];
    save({ categories: next }, has ? `${c} is showing again` : `${c} hidden`);
  };

  const addKeyword = () => {
    const k = keywordInput.trim().toLowerCase();
    if (!k || rules.hiddenKeywords.includes(k)) return setKeywordInput('');
    save({ keywords: [...rules.hiddenKeywords, k] }, `Hiding names with "${k}"`).then((ok) => ok && setKeywordInput(''));
  };
  const removeKeyword = (k: string) => save({ keywords: rules.hiddenKeywords.filter((x) => x !== k) }, `"${k}" removed`);

  const keywordMatches = (k: string) => products.filter((p) => p.name.toLowerCase().includes(k.toLowerCase())).length;
  const typedMatches = keywordInput.trim() ? keywordMatches(keywordInput.trim()) : 0;

  return (
    <div className="pb-28">
      <h1 className="text-2xl font-bold text-gray-800 mb-1">Hidden Logs</h1>
      <p className="text-gray-500 text-sm mb-5">
        Hide HStora logs from your site, search, homepage, API and child panels. Hidden logs can&apos;t be bought.
        Changes show within about a minute.
      </p>

      {loading ? (
        <p className="text-gray-500">Loading products…</p>
      ) : error ? (
        <div>
          <p className="text-gray-600 mb-2">{error}</p>
          <button onClick={load} className="text-sm font-semibold text-[var(--primary)]">Try again</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 mb-5">
            {[
              ['Total', products.length],
              ['Showing', products.length - hiddenCount],
              ['Hidden', hiddenCount],
            ].map(([l, n]) => (
              <div key={l as string} className="card p-3 text-center">
                <p className="text-lg font-bold text-gray-800">{(n as number).toLocaleString()}</p>
                <p className="text-xs text-gray-500">{l}</p>
              </div>
            ))}
          </div>

          {/* Keywords */}
          <div className="card p-4 mb-4">
            <h2 className="font-semibold text-gray-800 mb-1">Hide by keyword</h2>
            <p className="text-xs text-gray-500 mb-3">
              Any log whose name contains the word is hidden, including new ones HStora adds later.
            </p>
            <div className="flex gap-2">
              <input
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addKeyword()}
                placeholder="e.g. slovakia"
                className="input-field flex-1 min-w-0"
              />
              <button onClick={addKeyword} disabled={saving || !keywordInput.trim()} className="btn-primary px-4 text-sm disabled:opacity-50">
                Hide
              </button>
            </div>
            {keywordInput.trim() && (
              <p className="text-xs text-gray-500 mt-1.5">Matches {typedMatches.toLocaleString()} logs right now.</p>
            )}
            {rules.hiddenKeywords.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {rules.hiddenKeywords.map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200 rounded-full pl-3 pr-1 py-1">
                    {k} <span className="text-red-400 font-normal">({keywordMatches(k)})</span>
                    <button onClick={() => removeKeyword(k)} disabled={saving} className="w-5 h-5 rounded-full hover:bg-red-100" aria-label={`Remove ${k}`}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Categories */}
          <div className="card p-4 mb-4">
            <h2 className="font-semibold text-gray-800 mb-1">Hide by category</h2>
            <p className="text-xs text-gray-500 mb-3">Tap a category to hide or show all of it.</p>
            <div className="flex flex-wrap gap-2">
              {categories.map(([c, n]) => {
                const hidden = rules.hiddenCategories.includes(c);
                return (
                  <button
                    key={c}
                    onClick={() => toggleCategory(c)}
                    disabled={saving}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${
                      hidden ? 'bg-red-50 text-red-700 border-red-200 line-through' : 'bg-white text-gray-700 border-gray-200'
                    }`}
                  >
                    {hidden ? '🚫 ' : ''}
                    {c} ({n})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Products */}
          <div className="card p-4">
            <h2 className="font-semibold text-gray-800 mb-3">Hide specific logs</h2>
            <div className="flex flex-col sm:flex-row gap-2 mb-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or id…"
                className="input-field flex-1"
              />
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field sm:w-48">
                <option value="all">All categories</option>
                {categories.map(([c]) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex rounded-lg border border-gray-200 overflow-hidden">
                {(['all', 'visible', 'hidden'] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    className={`px-3 py-1.5 text-xs font-semibold capitalize ${view === v ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-600'}`}
                  >
                    {v === 'visible' ? 'Showing' : v}
                  </button>
                ))}
              </div>
              <button onClick={toggleAllFiltered} className="text-xs font-semibold text-[var(--primary)]">
                {allFilteredSelected ? 'Unmark all' : `Mark all ${filtered.length.toLocaleString()}`}
              </button>
            </div>

            {filtered.length === 0 ? (
              <p className="text-sm text-gray-500 py-4 text-center">No logs match.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {filtered.slice(0, shown).map(({ p, reason }) => {
                  const on = selected.has(p.hstoraProductId);
                  return (
                    <label key={p.hstoraProductId} className={`flex items-start gap-3 py-2.5 cursor-pointer ${reason ? 'opacity-60' : ''}`}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(p.hstoraProductId)}
                        className="mt-1 w-4 h-4 accent-[var(--primary)] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-800 leading-snug break-words">{p.name}</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          #{p.hstoraProductId} · {p.category} · ₦{p.realBasePrice.toLocaleString()} base
                          {reason && <span className="ml-1 font-semibold text-red-600">· {REASON_LABEL[reason]}</span>}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
            {filtered.length > shown && (
              <button onClick={() => setShown((n) => n + PAGE)} className="w-full mt-3 py-2 text-sm font-semibold text-[var(--primary)]">
                Show more ({(filtered.length - shown).toLocaleString()} left)
              </button>
            )}
          </div>
        </>
      )}

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md bg-gray-900 text-white rounded-2xl shadow-xl p-3 flex items-center gap-2">
          <span className="text-sm font-semibold flex-1">{selected.size.toLocaleString()} marked</span>
          <button onClick={() => setSelected(new Set())} className="text-xs text-gray-300 px-2">Clear</button>
          <button onClick={() => bulk(false)} disabled={saving} className="text-xs font-bold px-3 py-2 rounded-lg bg-white/15 disabled:opacity-50">
            Unhide
          </button>
          <button onClick={() => bulk(true)} disabled={saving} className="text-xs font-bold px-3 py-2 rounded-lg bg-red-500 disabled:opacity-50">
            Hide
          </button>
        </div>
      )}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white text-sm px-4 py-2 rounded-full shadow-lg">{toast}</div>
      )}
    </div>
  );
}
