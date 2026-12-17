'use client';
import Link from 'next/link';
import { useRecentlyViewed } from '@/lib/recentlyViewedContext';

function hrefFor(item: { productId: string; type: string }) {
  if (item.type === 'account') return `/accounts/${item.productId}`;
  if (item.type === 'catalog') return `/catalog`;
  return `/smm`;
}

// Nudges the user back to the last product they looked at but didn't buy.
// Reads from the same localStorage-backed history as the Recently Viewed
// page - renders nothing if there's no history yet, so it never shows an
// empty/awkward card for a brand-new visitor.
export default function ContinueBrowsingCard() {
  const { items } = useRecentlyViewed();
  const last = items[0];

  if (!last) return null;

  return (
    <div className="card p-6 mb-8 flex items-center justify-between gap-4 flex-wrap bg-gradient-to-br from-gray-50 to-white">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Continue where you left off</p>
        <p className="text-lg font-bold text-gray-800 truncate">{last.name}</p>
        {last.price !== undefined && (
          <p className="text-sm text-[var(--primary)] font-semibold">₦{last.price.toLocaleString()}</p>
        )}
      </div>
      <Link href={hrefFor(last)} className="btn-primary text-sm py-2 px-5 shrink-0">
        Continue →
      </Link>
    </div>
  );
}
