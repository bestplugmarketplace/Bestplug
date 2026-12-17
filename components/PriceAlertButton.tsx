'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

// "Alert me if the price drops" toggle on a logs product page.
export default function PriceAlertButton({ productId }: { productId: string }) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const headers = (): Record<string, string> => {
    const t = localStorage.getItem('token');
    return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
  };

  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    fetch(`/api/price-alerts?productId=${encodeURIComponent(productId)}`, { headers: headers() })
      .then((r) => r.json())
      .then((d) => setOn(!!d.watching))
      .catch(() => {});
  }, [productId]);

  const toggle = async () => {
    if (!localStorage.getItem('token')) return router.push(`/login?next=/accounts/${productId}`);
    setBusy(true);
    setNote('');
    try {
      const r = await fetch('/api/price-alerts', { method: on ? 'DELETE' : 'POST', headers: headers(), body: JSON.stringify({ productId }) });
      const d = await r.json();
      if (d.success) {
        setOn(!!d.watching);
        setNote(d.watching ? "We'll notify you when the price drops." : 'Price alert removed.');
      } else setNote(d.error || 'Could not update');
    } catch {
      setNote('Network error');
    }
    setBusy(false);
  };

  return (
    <div>
      <button
        onClick={toggle}
        disabled={busy}
        className={`w-full py-2.5 rounded-xl text-sm font-semibold border disabled:opacity-50 ${on ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-gray-200 text-gray-600'}`}
      >
        {on ? '✓ Watching price - tap to stop' : '📉 Alert me if the price drops'}
      </button>
      {note && <p className="text-[11px] text-gray-500 mt-1 text-center">{note}</p>}
    </div>
  );
}
