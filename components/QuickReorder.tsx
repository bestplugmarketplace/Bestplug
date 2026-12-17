'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

// Home page "Order again" row: the customer's last few different purchases,
// one tap back to the same product / service / plan, pre-filled.

interface Order { _id: string; type: string; description: string; metadata?: any }

function linkFor(o: Order): string | null {
  const m = o.metadata || {};
  if (o.type === 'account_purchase' && m.productId) return `/accounts/${m.productId}`;
  if (o.type === 'smm' && m.serviceId)
    return `/smm?service=${encodeURIComponent(m.serviceId)}${m.link ? `&link=${encodeURIComponent(m.link)}` : ''}${m.quantity ? `&qty=${m.quantity}` : ''}`;
  if (o.type === 'premium_order' && m.productId) return `/premium?product=${m.productId}${m.optionId ? `&option=${m.optionId}` : ''}`;
  return null;
}

const ICON: Record<string, string> = { account_purchase: '🗂️', smm: '🚀', premium_order: '👑' };

function label(o: Order) {
  const m = o.metadata || {};
  if (o.type === 'smm') return m.serviceName || o.description.replace(/^SMM order:\s*/, '');
  if (o.type === 'premium_order') return `${m.title || 'Premium'} - ${m.optionLabel || ''}`;
  return o.description.replace(/^(Purchased|Bought):?\s*/i, '');
}

export default function QuickReorder() {
  const [items, setItems] = useState<{ key: string; href: string; text: string; icon: string }[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/orders', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        const seen = new Set<string>();
        const out: { key: string; href: string; text: string; icon: string }[] = [];
        for (const o of (d.orders || []) as Order[]) {
          if (o.metadata?.productType === 'physical') continue;
          const href = linkFor(o);
          if (!href) continue;
          const key = href.split('&')[0];
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ key, href, text: label(o), icon: ICON[o.type] || '🛒' });
          if (out.length >= 6) break;
        }
        setItems(out);
      })
      .catch(() => {});
  }, []);

  if (!items.length) return null;
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-bold text-gray-800">↺ Order again</h2>
        <Link href="/orders" className="text-xs font-semibold text-[var(--primary)]">All orders ›</Link>
      </div>
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
        {items.map((it) => (
          <Link key={it.key} href={it.href} className="card shrink-0 w-44 rounded-2xl p-3 active:scale-[0.98] transition-transform">
            <span className="text-xl">{it.icon}</span>
            <p className="text-xs text-gray-800 font-semibold mt-1 line-clamp-2 leading-snug">{it.text}</p>
            <p className="text-[11px] font-bold text-[var(--primary)] mt-1.5">Buy again ›</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
