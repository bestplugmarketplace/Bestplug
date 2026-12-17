'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Status { streak: number; doneToday: boolean; nextDay: number; nextReward: number; rewards: number[]; eligible: boolean }

// Home page daily check-in card with a 7-day strip.
export default function DailyCheckIn({ onReward }: { onReward?: (balance: number) => void }) {
  const [st, setSt] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('token') || ''}` });

  const load = () =>
    fetch('/api/checkin', { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => d.success && setSt(d))
      .catch(() => {});
  useEffect(() => {
    if (localStorage.getItem('token')) load();
  }, []);

  const claim = async () => {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/checkin', { method: 'POST', headers: headers() });
      const d = await r.json();
      if (d.success) {
        setMsg(`🎉 +₦${d.reward} added! Day ${d.day} of 7.`);
        onReward?.(d.newBalance);
      } else setMsg(d.error || 'Could not check in');
      load();
    } catch {
      setMsg('Network error');
    }
    setBusy(false);
  };

  if (!st) return null;
  const done = st.doneToday ? ((st.streak - 1) % 7) + 1 : (st.streak % 7);
  return (
    <div className="card rounded-2xl p-4 mb-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <p className="font-bold text-gray-800">📅 Daily check-in</p>
          <p className="text-[11px] text-gray-500">
            {st.streak > 0 ? `🔥 ${st.streak}-day streak` : 'Check in every day - day 7 pays ₦' + st.rewards[6]}
          </p>
        </div>
        {st.eligible ? (
          <button
            onClick={claim}
            disabled={busy || st.doneToday}
            className="shrink-0 text-xs font-bold px-4 py-2 rounded-xl bg-[var(--primary)] text-white disabled:opacity-50"
          >
            {st.doneToday ? '✓ Done today' : busy ? '…' : `Claim ₦${st.nextReward}`}
          </button>
        ) : (
          <Link href="/fund" className="shrink-0 text-[11px] font-semibold text-[var(--primary)] text-right">Fund once<br />to unlock ›</Link>
        )}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {st.rewards.map((r, i) => {
          const got = i < done;
          return (
            <div key={i} className={`rounded-lg py-1.5 text-center border ${got ? 'bg-emerald-50 border-emerald-200' : i === 6 ? 'border-amber-300 bg-amber-50' : 'border-gray-200'}`}>
              <p className="text-[9px] text-gray-500">Day {i + 1}</p>
              <p className={`text-[11px] font-bold ${got ? 'text-emerald-600' : i === 6 ? 'text-amber-600' : 'text-gray-700'}`}>{got ? '✓' : `₦${r}`}</p>
            </div>
          );
        })}
      </div>
      {msg && <p className="text-xs text-gray-600 mt-2 text-center">{msg}</p>}
    </div>
  );
}
