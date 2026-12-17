'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isMainStoreHost } from '@/lib/mainStoreHost';

interface Prices {
  smm: { label: string; icon: string; items: { metric: string; from: number }[] }[];
  numbers: { service: string; from: number }[];
  accounts: { category: string; count: number }[];
}

// Public price preview for visitors who haven't signed up yet. Shown only on
// the main store: child panels charge their own markup.
export default function HomePrices() {
  const [prices, setPrices] = useState<Prices | null>(null);

  useEffect(() => {
    if (!isMainStoreHost()) return;
    fetch('/api/public/prices')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && (d.smm?.length || d.numbers?.length || d.accounts?.length)) setPrices({ smm: d.smm || [], numbers: d.numbers || [], accounts: d.accounts || [] });
      })
      .catch(() => {});
  }, []);

  if (!prices) return null;

  return (
    <section id="prices" className="py-16 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2 text-center">See the prices first</h2>
        <p className="text-gray-600 text-center mb-10">No sign-up needed to look. Prices are in naira and update live.</p>

        {prices.smm.length > 0 && (
          <>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500 mb-3">Social media growth, from (per 1,000)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
              {prices.smm.map((p) => (
                <Link href="/smm" key={p.label} className="card p-4 block">
                  <p className="font-bold text-gray-800 mb-2">{p.icon} {p.label}</p>
                  {p.items.map((i) => (
                    <div key={i.metric} className="flex justify-between text-sm py-1">
                      <span className="text-gray-600">{i.metric}</span>
                      <span className="font-semibold text-[var(--primary)]">₦{i.from.toLocaleString()}</span>
                    </div>
                  ))}
                </Link>
              ))}
            </div>
          </>
        )}

        {prices.numbers.length > 0 && (
          <>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500 mb-3">Virtual numbers, from (per number)</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
              {prices.numbers.map((n) => (
                <Link href="/numbers" key={n.service} className="card p-3 text-center block">
                  <p className="text-sm text-gray-600">{n.service}</p>
                  <p className="font-bold text-[var(--primary)]">₦{n.from.toLocaleString()}</p>
                </Link>
              ))}
            </div>
          </>
        )}

        {prices.accounts.length > 0 && (
          <>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500 mb-3">Accounts in stock right now</h3>
            <div className="flex flex-wrap gap-2 mb-8">
              {prices.accounts.map((a) => (
                <Link href="/logs" key={a.category} className="px-3 py-2 rounded-full border border-gray-200 text-sm text-gray-700 hover:border-[var(--primary)]">
                  {a.category} <span className="text-gray-400">· {a.count} listing{a.count === 1 ? '' : 's'}</span>
                </Link>
              ))}
            </div>
          </>
        )}

        <p className="text-xs text-gray-500 text-center">&ldquo;From&rdquo; shows the lowest price in each group. Exact prices for every service are in your dashboard.</p>
        <div className="text-center mt-4">
          <Link href="/register" className="btn-primary inline-block px-8">Create free account →</Link>
        </div>
      </div>
    </section>
  );
}
