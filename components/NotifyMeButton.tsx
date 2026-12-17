'use client';
import { useState } from 'react';
import { alertTypeFor, useHasStockAlert, setStockAlert, type AlertType } from '@/lib/stockAlertStore';

interface Props {
  productId: string;
  /** 'card' fills a product card's button slot; 'inline' is a small text button for list rows. */
  variant?: 'card' | 'inline';
}

// "Notify me when it's back" for a sold-out product. Renders nothing for
// product kinds that don't support alerts.
export default function NotifyMeButton({ productId, variant = 'card' }: Props) {
  const type = alertTypeFor(productId);
  if (!type) {
    return variant === 'card' ? (
      <div className="w-full text-center text-xs font-semibold py-2.5 rounded-lg bg-gray-100 text-gray-400">Sold Out</div>
    ) : null;
  }
  return <Inner productId={productId} type={type} variant={variant} />;
}

function Inner({ productId, type, variant }: { productId: string; type: AlertType; variant: 'card' | 'inline' }) {
  const on = useHasStockAlert(type, productId);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const click = async (e: React.MouseEvent) => {
    // Rows and cards can sit inside a link; a tap here must not navigate.
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    setNote('');
    const r = await setStockAlert(type, productId, !on);
    setBusy(false);
    if (r.ok) return;
    if (r.needLogin) {
      window.location.href = '/login';
      return;
    }
    setNote(r.inStock ? 'Back in stock now. Refresh the page.' : r.error || 'Something went wrong. Try again.');
  };

  const label = busy ? 'Saving...' : on ? "🔔 We'll notify you · Undo" : '🔔 Notify me when back';

  if (variant === 'inline') {
    return (
      <span className="inline-flex flex-col items-start">
        <button
          onClick={click}
          disabled={busy}
          aria-pressed={on}
          className={`text-xs font-semibold underline-offset-2 hover:underline disabled:opacity-60 ${on ? 'text-green-700' : 'text-[var(--primary)]'}`}
        >
          {label}
        </button>
        {note && <span role="status" className="text-[11px] text-gray-500">{note}</span>}
      </span>
    );
  }

  return (
    <div>
      <button
        onClick={click}
        disabled={busy}
        aria-pressed={on}
        className={`w-full text-center text-xs font-bold py-2.5 rounded-lg border transition-colors disabled:opacity-60 ${
          on
            ? 'border-green-200 bg-green-50 text-green-700'
            : 'border-[var(--primary)] text-[var(--primary)] hover:bg-[color-mix(in_srgb,var(--primary)_10%,transparent)]'
        }`}
      >
        {label}
      </button>
      {note && <p role="status" className="text-[11px] text-gray-500 mt-1 text-center">{note}</p>}
    </div>
  );
}
