'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useCurrency } from '@/lib/currencyContext';

interface Product {
  id: string;
  name: string;
  category: string;
  price: number | string;
  stock: number | null;
}

// Search + quick chips, a boosting banner, and the top product categories
// as compact cards - the homepage "shop window".
export default function HomeShowcase() {
  const router = useRouter();
  const { format } = useCurrency();
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<Product[] | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    fetch('/api/logs/products', token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
      .then((r) => r.json())
      .then((d) => setProducts(Array.isArray(d.products) ? d.products : []))
      .catch(() => setProducts([]));
  }, []);

  // Top categories by number of products, in-stock items first.
  const groups = useMemo(() => {
    if (!products) return [];
    const map = new Map<string, Product[]>();
    for (const p of products) {
      const key = p.category || 'Other';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return [...map.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 3)
      .map(([name, items]) => ({
        name,
        items: [...items].sort((a, b) => Number(b.stock !== 0) - Number(a.stock !== 0)).slice(0, 3),
      }));
  }, [products]);

  const chips = groups.map((g) => g.name);

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <section className="mb-8">
      <form onSubmit={onSearch} className="mb-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products or categories..."
          aria-label="Search products or categories"
          className="w-full px-4 py-3 rounded-xl card text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[var(--primary)]"
        />
      </form>

      {chips.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 [scrollbar-width:none]">
          <span className="text-[10px] font-bold tracking-wide text-gray-400 shrink-0">POPULAR:</span>
          {chips.map((c) => (
            <Link
              key={c}
              href={`/search?q=${encodeURIComponent(c)}`}
              className="shrink-0 px-3 py-1.5 rounded-full card text-xs font-semibold text-gray-700 hover:border-[var(--primary)]"
            >
              {c}
            </Link>
          ))}
        </div>
      )}

      <Link
        href="/smm"
        className="flex items-center gap-3 p-4 mb-5 rounded-xl card hover:border-[var(--primary)] transition-colors"
      >
        <span className="w-10 h-10 rounded-xl bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] flex items-center justify-center text-xl">
          🚀
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-800 flex items-center gap-2">
            Boost Account
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--primary)] text-white">HOT</span>
          </p>
          <p className="text-xs text-gray-500 truncate">Followers, likes, views &amp; engagement</p>
        </div>
        <span className="text-gray-400">›</span>
      </Link>

      {products === null && (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 rounded-xl card animate-pulse" />
          ))}
        </div>
      )}

      {groups.map((g) => (
        <div key={g.name} className="mb-5">
          <div className="flex items-center justify-between px-4 py-2.5 rounded-t-xl bg-[var(--primary)] text-white">
            <h3 className="text-sm font-bold">{g.name}</h3>
            <Link href="/accounts" className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/20 hover:bg-white/30">
              See More ›
            </Link>
          </div>
          <div className="card rounded-t-none border-t-0 p-3 space-y-3">
            {g.items.map((p) => {
              const soldOut = p.stock === 0;
              return (
                <div key={p.id} className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                  <p className="text-xs font-bold text-gray-800 leading-snug line-clamp-2 break-words mb-2">{p.name}</p>
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        soldOut ? 'bg-gray-200 text-gray-500' : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {soldOut ? 'Sold out' : p.stock === null ? 'In stock' : `${p.stock} pcs.`}
                    </span>
                    <span className="text-xs font-bold text-gray-800">{format(parseFloat(String(p.price || '0')))}</span>
                  </div>
                  {soldOut ? (
                    <div className="w-full text-center text-xs font-semibold py-2 rounded-lg bg-gray-100 text-gray-400 cursor-not-allowed">
                      Sold Out
                    </div>
                  ) : (
                    <Link
                      href={`/accounts/${p.id}`}
                      className="block w-full text-center text-xs font-bold py-2 rounded-lg bg-[var(--primary)] text-white hover:bg-[var(--primary-dark)] transition-colors"
                    >
                      Get Now ›
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
