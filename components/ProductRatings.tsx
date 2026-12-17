'use client';
import { useEffect, useState } from 'react';

interface Review { _id: string; displayName: string; rating: number; comment: string; updatedAt: string }
interface Data { average: number; count: number; reviews: Review[]; mine: { rating: number; comment: string } | null; canRate: boolean }

const Stars = ({ n, size = 'text-base' }: { n: number; size?: string }) => (
  <span className={`${size} tracking-tight`} aria-label={`${n} out of 5`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <span key={i} className={i <= Math.round(n) ? 'text-amber-400' : 'text-gray-300'}>★</span>
    ))}
  </span>
);

// Ratings block on a product page: average, recent reviews, and a rating
// form for customers who bought it.
export default function ProductRatings({ productId }: { productId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const headers = (): Record<string, string> => {
    const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
  };
  const load = () =>
    fetch(`/api/ratings?productId=${encodeURIComponent(productId)}`, { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!d.success) return;
        setData(d);
        if (d.mine) {
          setRating(d.mine.rating);
          setComment(d.mine.comment || '');
        }
      })
      .catch(() => {});
  useEffect(() => {
    load();
  }, [productId]);

  const submit = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/ratings', { method: 'POST', headers: headers(), body: JSON.stringify({ productId, rating, comment }) });
      const d = await r.json();
      setMsg(d.success ? 'Thanks for your rating!' : d.error || 'Could not save');
      if (d.success) load();
    } catch {
      setMsg('Network error');
    }
    setBusy(false);
  };

  if (!data) return null;
  if (!data.count && !data.canRate) return null;

  return (
    <div id="ratings" className="card rounded-2xl p-5 mt-6 scroll-mt-20">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-gray-800">Customer ratings</h2>
        {data.count > 0 && (
          <span className="flex items-center gap-1.5 text-sm">
            <Stars n={data.average} /> <b className="text-gray-800">{data.average.toFixed(1)}</b>
            <span className="text-gray-400">({data.count})</span>
          </span>
        )}
      </div>

      {data.canRate && (
        <div className="mt-4 rounded-xl bg-gray-50 p-3">
          <p className="text-xs font-semibold text-gray-600 mb-1">{data.mine ? 'Your rating (tap to change)' : 'You bought this - how was it?'}</p>
          <div className="flex gap-1 text-3xl">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} onClick={() => setRating(i)} aria-label={`${i} stars`} className={i <= rating ? 'text-amber-400' : 'text-gray-300'}>
                ★
              </button>
            ))}
          </div>
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Short comment (optional)"
            maxLength={500}
            className="input-field text-sm mt-2"
          />
          <button onClick={submit} disabled={busy || !rating} className="btn-primary w-full text-sm mt-2 disabled:opacity-50">
            {busy ? 'Saving…' : data.mine ? 'Update rating' : 'Submit rating'}
          </button>
          {msg && <p className="text-xs text-gray-600 mt-1.5 text-center">{msg}</p>}
        </div>
      )}

      {data.reviews.length > 0 && (
        <div className="mt-4 divide-y divide-gray-100">
          {data.reviews.map((r) => (
            <div key={r._id} className="py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-gray-700">{r.displayName} <span className="text-[10px] text-emerald-600">✓ Verified buyer</span></span>
                <Stars n={r.rating} size="text-xs" />
              </div>
              {r.comment && <p className="text-sm text-gray-600 mt-0.5">{r.comment}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
