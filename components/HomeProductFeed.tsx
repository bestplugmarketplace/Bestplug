'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { iconFor } from '@/lib/categoryIcons';
import { formatNaira } from '@/lib/money';
import { isMainStoreHost } from '@/lib/mainStoreHost';

// Home page: search with popular chips, then each log category as a
// gradient banner with its top 3 products and a "View all" link.

interface Item { id: string; name: string; price: number; stock: number | null }
interface Section { name: string; total: number; top: Item[] }

const PER_SECTION = 3;
const CACHE_KEY = 'home-feed-v1';

export default function HomeProductFeed() {
  const router = useRouter();
  const [sections, setSections] = useState<Section[] | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    // Show the last feed instantly, then refresh it in the background.
    try {
      const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (Array.isArray(saved) && saved.length) setSections(saved);
    } catch { /* ignore */ }
    // Main store: same prices for everyone, so ask anonymously and get the
    // CDN-cached copy. Child panels send the login for their own prices.
    const token = isMainStoreHost() ? null : localStorage.getItem('token');
    fetch('/api/home/feed', token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.sections)) {
          setSections(d.sections);
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(d.sections));
          } catch { /* ignore */ }
        }
      })
      .catch(() => setSections((s) => s ?? []));
  }, []);

  const popular = (sections || []).slice(0, 6).map((s) => s.name);
  const go = (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = q.trim();
    router.push(t ? `/accounts?q=${encodeURIComponent(t)}` : '/accounts');
  };

  return (
    <>
      <div className="card rounded-2xl p-4 mb-5">
        <form onSubmit={go} className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search for products or categories"
            className="input-field rounded-xl pl-11"
            enterKeyHint="search"
          />
        </form>
        {popular.length > 0 && (
          <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar">
            <span className="text-xs text-gray-500 shrink-0">Popular:</span>
            {popular.map((c) => (
              <Link
                key={c}
                href={`/accounts?category=${encodeURIComponent(c)}`}
                className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-full border border-gray-200 text-gray-700 whitespace-nowrap"
              >
                {iconFor(c)} {c}
              </Link>
            ))}
          </div>
        )}
      </div>

      {sections === null ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-gray-200 animate-pulse" />
          ))}
        </div>
      ) : sections.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-8">No products available right now.</p>
      ) : (
        sections.map((s) => (
          <section key={s.name} className="mb-6">
            <div className="rounded-2xl p-3.5 flex items-center gap-3 text-white bg-gradient-to-r from-[var(--primary)] to-indigo-600 shadow-md mb-3">
              <span className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-xl shrink-0">{iconFor(s.name)}</span>
              <div className="flex-1 min-w-0">
                <p className="font-extrabold uppercase tracking-wide truncate">{s.name}</p>
                <p className="text-[11px] text-white/80">{s.total} product{s.total === 1 ? '' : 's'} available</p>
              </div>
              <Link href={`/accounts?category=${encodeURIComponent(s.name)}`} className="shrink-0 text-xs font-bold px-3.5 py-2 rounded-xl bg-white text-[var(--primary)]">
                See more ›
              </Link>
            </div>

            <div className="space-y-2.5">
              {s.top.map((p) => {
                const sold = p.stock !== null && p.stock <= 0;
                return (
                  <div key={p.id} className={`card rounded-2xl p-3.5 flex items-start gap-3 ${sold ? 'opacity-60' : ''}`}>
                    <span className="w-12 h-12 rounded-xl bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] flex items-center justify-center text-2xl shrink-0">
                      {iconFor(s.name)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <Link href={`/accounts/${p.id}`} className="text-sm text-gray-800 leading-snug line-clamp-4">
                        {p.name}
                      </Link>
                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(() => {
                            const low = p.stock !== null && p.stock > 0 && p.stock <= 10;
                            return (
                              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${sold ? 'bg-gray-100 text-gray-500' : low ? 'bg-green-100 text-green-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                {p.stock === null ? 'In stock' : low ? `🔥 Only ${p.stock} left` : `${p.stock.toLocaleString()} pcs.`}
                              </span>
                            );
                          })()}
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-[var(--primary)]">
                            {formatNaira(p.price).replace('.00', '')}
                          </span>
                        </div>
                        {sold ? (
                          <span className="text-xs font-semibold px-3.5 py-2 rounded-xl bg-gray-100 text-gray-400 shrink-0">Sold ›</span>
                        ) : (
                          <Link href={`/accounts/${p.id}`} className="text-xs font-bold px-4 py-2 rounded-xl bg-[var(--primary)] text-white shrink-0">
                            Buy ›
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {s.total > PER_SECTION && (
              <Link
                href={`/accounts?category=${encodeURIComponent(s.name)}`}
                className="block text-center text-sm font-semibold text-[var(--primary)] py-3 mt-2.5 rounded-2xl border border-dashed border-gray-200"
              >
                View all {s.total} products ›
              </Link>
            )}
          </section>
        ))
      )}
    </>
  );
}
