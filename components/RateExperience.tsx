'use client';
import { useEffect, useState } from 'react';

// Asks customers with at least one successful order to rate the store.
// Good ratings with a comment appear on the homepage (first name + initial).
const DISMISS_KEY = 'rate_prompt_dismissed_at';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export default function RateExperience() {
  const [show, setShow] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let token: string | null = null;
    try {
      token = localStorage.getItem('token');
      const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissed && Date.now() - dismissed < SNOOZE_MS) return;
    } catch {}
    if (!token) return;
    fetch('/api/reviews/store', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.eligible && !d.review) setShow(true);
      })
      .catch(() => {});
  }, []);

  if (!show) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
    setShow(false);
  };

  const submit = async () => {
    if (!rating) {
      setError('Tap a star to rate us first.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/reviews/store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ rating, comment }),
      });
      const data = await res.json();
      if (data.success) setDone(true);
      else setError(data.error || 'Could not save your rating. Please try again.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="card p-4 mb-6 text-sm font-semibold text-green-700 bg-green-50">
        Thank you for rating us! 🙏
      </div>
    );
  }

  return (
    <div className="card p-4 mb-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-bold text-gray-800">How was your experience?</p>
          <p className="text-xs text-gray-500">It takes ten seconds and helps other buyers.</p>
        </div>
        <button onClick={dismiss} className="text-xs text-gray-500 hover:text-gray-700 shrink-0">Not now</button>
      </div>

      <div className="flex gap-1 my-3" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => setRating(n)}
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={`text-3xl leading-none transition-transform active:scale-90 ${n <= rating ? 'text-[var(--primary)]' : 'text-gray-300'}`}
          >
            ★
          </button>
        ))}
      </div>

      {rating > 0 && (
        <>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 500))}
            placeholder="What did you like, or what should we fix? (optional)"
            rows={3}
            className="input-field text-sm"
          />
          <p className="text-xs text-gray-500 mt-1 mb-3">
            Your first name, last initial and comment may be shown on our homepage.
          </p>
          <button onClick={submit} disabled={saving} className="btn-primary disabled:opacity-50">
            {saving ? 'Sending...' : 'Send rating'}
          </button>
        </>
      )}
      {error && <p className="text-xs font-semibold text-red-700 mt-2">{error}</p>}
    </div>
  );
}
