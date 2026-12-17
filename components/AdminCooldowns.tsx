'use client';

import { useEffect, useState } from 'react';

interface Cool { key: string; label: string; minutesLeft: number }

// Shows services paused because a provider ran out of balance, with a
// Resume button for after you've topped the provider up.
export default function AdminCooldowns() {
  const [list, setList] = useState<Cool[]>([]);
  const [busy, setBusy] = useState(false);
  const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` });

  const load = () =>
    fetch('/api/admin/cooldowns', { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => d.success && setList(d.cooldowns || []))
      .catch(() => {});

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  const resume = async (key?: string) => {
    setBusy(true);
    await fetch('/api/admin/cooldowns', { method: 'DELETE', headers: headers(), body: JSON.stringify(key ? { key } : {}) }).catch(() => {});
    await load();
    setBusy(false);
  };

  if (!list.length) return null;
  return (
    <div className="mb-6 rounded-xl border border-sky-200 bg-sky-50 p-4">
      <p className="font-semibold text-sky-900 mb-1">🧊 Paused: provider out of balance</p>
      <p className="text-xs text-sky-800 mb-3">Top up the provider, then tap Resume. Otherwise it resumes by itself when the time runs out.</p>
      <div className="space-y-2">
        {list.map((c) => (
          <div key={c.key} className="flex items-center justify-between gap-2 bg-white rounded-lg px-3 py-2">
            <span className="text-sm text-gray-800">
              <b>{c.label}</b> · {c.minutesLeft} min left
            </span>
            <button onClick={() => resume(c.key)} disabled={busy} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-sky-600 text-white disabled:opacity-50">
              Resume
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
