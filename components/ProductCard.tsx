import Link from 'next/link';
import type { ReactNode } from 'react';
import ShareButton from './ShareButton';

interface ProductCardProps {
  href: string;
  name: string;
  priceText: string;
  stock: number | null | undefined;
  icon?: string;
  inHouse?: boolean;
  badge?: string;
  topRight?: ReactNode;
  /** Shown in place of the grey "Sold Out" bar when the product is sold out. */
  soldOutAction?: ReactNode;
}

// Shared product card: title, stock pill, price and a clear "Get Now"
// button. Sold-out items show `soldOutAction` (e.g. a "Notify me" button)
// when given, otherwise a grey, non-tappable "Sold Out" bar.
export const LOW_STOCK = 10;

export default function ProductCard({ href, name, priceText, stock, icon, inHouse, badge, topRight, soldOutAction }: ProductCardProps) {
  const soldOut = stock === 0;
  // Nudge buyers when only a few are left.
  const low = typeof stock === 'number' && stock > 0 && stock <= LOW_STOCK;
  const stockLabel = soldOut
    ? 'Sold out'
    : low
      ? `🔥 Only ${stock} left`
      : typeof stock === 'number'
        ? `${stock.toLocaleString()} pcs.`
        : 'In stock';

  return (
    <div className={`card p-4 min-w-0 relative ${soldOut && !soldOutAction ? 'opacity-70' : ''}`}>
      {topRight && <div className="absolute top-3 right-3 z-10">{topRight}</div>}
      <div className="flex items-start gap-3 mb-3 pr-8">
        {icon && (
          <span className="w-10 h-10 shrink-0 rounded-xl bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] flex items-center justify-center text-xl">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          {(badge || inHouse) && (
            <div className="flex items-center gap-1.5 flex-wrap mb-1">
              {badge && (
                <span className="text-[10px] font-semibold text-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] px-2 py-0.5 rounded-full">
                  {badge}
                </span>
              )}
              {inHouse && (
                <span className="text-[10px] font-semibold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">IN HOUSE</span>
              )}
            </div>
          )}
          <h3 className="text-sm font-bold text-gray-800 leading-snug line-clamp-3 break-words">{name}</h3>
        </div>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
            soldOut ? 'bg-gray-200 text-gray-500' : low ? 'bg-green-100 text-green-700' : 'bg-green-100 text-green-700'
          }`}
        >
          {stockLabel}
        </span>
        <span className="text-base font-extrabold text-[var(--primary)] whitespace-nowrap">{priceText}</span>
      </div>
      {soldOut && soldOutAction ? (
        soldOutAction
      ) : soldOut ? (
        <div className="w-full text-center text-xs font-semibold py-2.5 rounded-lg bg-gray-100 text-gray-400 cursor-not-allowed">
          Sold Out
        </div>
      ) : (
        <div className="flex gap-2">
          <ShareButton url={href} title={name} className="flex-1 text-xs font-bold py-2.5" />
          <Link
            href={href}
            className="flex-[2] block text-center text-xs font-bold py-2.5 rounded-lg bg-[var(--primary)] text-white hover:bg-[var(--primary-dark)] transition-colors"
          >
            Get Now ›
          </Link>
        </div>
      )}
    </div>
  );
}
