'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Summary {
  prepaidBalance: number;
  alertThreshold: number;
  gatewayEnabled?: boolean;
  walletBalance: number;
  earnings: number;
  history: { _id: string; type: string; amount: number; description: string; createdAt: string }[];
}

const QUICK = [5000, 10000, 20000, 50000];
const naira = (n: number) => `₦${(Math.round(n * 100) / 100).toLocaleString()}`;

// Reseller prepaid balance: top up from wallet or panel earnings, set a
// low-balance alert, see recent movements.
export default function PanelPrepaidCard({ onChange }: { onChange?: () => void }) {
  const [data, setData] = useState<Summary | null>(null);
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState<'wallet' | 'earnings'>('wallet');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [alertInput, setAlertInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` });

  const load = async () => {
    try {
      const r = await fetch('/api/panel/prepaid', { headers: headers(), cache: 'no-store' });
      const d = await r.json();
      if (d.success) {
        setData(d);
        setAlertInput(String(d.alertThreshold));
      }
    } catch { /* ignore */ }
  };
  useEffect(() => {
    load();
  }, []);

  const available = data ? (source === 'wallet' ? data.walletBalance : data.earnings) : 0;

  const topUp = async () => {
    const n = Number(amount);
    if (!n) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/panel/prepaid', { method: 'POST', headers: headers(), body: JSON.stringify({ amount: n, source }) });
      const d = await r.json();
      if (d.success) {
        setMsg({ ok: true, text: `${naira(n)} added to your prepaid balance.` });
        setAmount('');
        await load();
        onChange?.();
      } else setMsg({ ok: false, text: d.error || 'Top-up failed' });
    } catch {
      setMsg({ ok: false, text: 'Network error - try again.' });
    }
    setBusy(false);
  };

  const saveAlert = async () => {
    setBusy(true);
    try {
      const r = await fetch('/api/panel/prepaid', { method: 'PATCH', headers: headers(), body: JSON.stringify({ alertThreshold: Number(alertInput) }) });
      const d = await r.json();
      setMsg(d.success ? { ok: true, text: 'Alert saved.' } : { ok: false, text: d.error || 'Could not save' });
      if (d.success) await load();
    } catch {
      setMsg({ ok: false, text: 'Network error - try again.' });
    }
    setBusy(false);
  };

  if (!data) return null;
  const low = data.alertThreshold > 0 && data.prepaidBalance < data.alertThreshold;

  return (
    <div className="card p-5 mb-6">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h2 className="font-bold text-gray-800">Prepaid Balance</h2>
          <p className="text-xs text-gray-500">For your own payment gateway: our price is taken from here on each of your customers&apos; orders.</p>
        </div>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${data.gatewayEnabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
          {data.gatewayEnabled ? 'In use' : 'Not in use yet'}
        </span>
      </div>

      <p className={`text-3xl font-extrabold mt-3 ${low ? 'text-red-600' : 'text-gray-800'}`}>{naira(data.prepaidBalance)}</p>
      {low && <p className="text-xs text-red-600 mt-1">Below your alert level of {naira(data.alertThreshold)}. Top up so orders don&apos;t stop.</p>}
      {data.gatewayEnabled && data.prepaidBalance <= 0 && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 rounded-lg p-2 mt-2">⛔ Your customers can&apos;t place orders until you top up.</p>
      )}

      <div className="mt-4">
        <p className="text-xs font-semibold text-gray-600 mb-1.5">Top up from</p>
        <div className="grid grid-cols-2 gap-2 mb-3">
          {([
            ['wallet', 'Main wallet', data.walletBalance],
            ['earnings', 'Panel earnings', data.earnings],
          ] as const).map(([k, label, bal]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSource(k)}
              className={`text-left rounded-lg border p-2.5 ${source === k ? 'border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_8%,transparent)]' : 'border-gray-200'}`}
            >
              <p className="text-xs font-semibold text-gray-800">{label}</p>
              <p className="text-[11px] text-gray-500">{naira(bal)}</p>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mb-2">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setAmount(String(q))}
              disabled={q > available}
              className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${amount === String(q) ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'border-gray-200 text-gray-700'} disabled:opacity-40`}
            >
              {naira(q)}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="number"
            min={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (min ₦1,000)"
            className="input-field flex-1 min-w-0 text-sm"
          />
          <button onClick={topUp} disabled={busy || !Number(amount) || Number(amount) > available} className="btn-primary px-4 text-sm disabled:opacity-50">
            {busy ? '…' : 'Top up'}
          </button>
        </div>
        {source === 'wallet' && Number(amount) > data.walletBalance && (
          <p className="text-xs text-red-600 mt-1.5">
            Not enough in your wallet. <Link href="/fund" className="underline font-semibold">Fund wallet</Link>
          </p>
        )}
        {msg && <p className={`text-xs mt-2 ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.text}</p>}
      </div>

      <div className="mt-4 pt-4 border-t border-gray-100">
        <p className="text-xs font-semibold text-gray-600 mb-1.5">Alert me when it drops below</p>
        <div className="flex gap-2">
          <input type="number" min={0} value={alertInput} onChange={(e) => setAlertInput(e.target.value)} className="input-field flex-1 min-w-0 text-sm" />
          <button onClick={saveAlert} disabled={busy} className="px-4 text-sm font-semibold rounded-lg border border-gray-200 text-gray-700 disabled:opacity-50">
            Save
          </button>
        </div>
      </div>

      {data.history.length > 0 && (
        <div className="mt-4 pt-4 border-t border-gray-100">
          <button onClick={() => setShowHistory((v) => !v)} className="text-xs font-semibold text-[var(--primary)]">
            {showHistory ? 'Hide history' : `Recent activity (${data.history.length})`}
          </button>
          {showHistory && (
            <div className="mt-2 divide-y divide-gray-100">
              {data.history.map((h) => {
                const plus = h.type !== 'panel_prepaid_charge';
                return (
                  <div key={h._id} className="py-2 flex justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-gray-800 truncate">{h.description}</p>
                      <p className="text-[10px] text-gray-400">{new Date(h.createdAt).toLocaleString()}</p>
                    </div>
                    <p className={`text-xs font-bold whitespace-nowrap ${plus ? 'text-green-600' : 'text-red-600'}`}>
                      {plus ? '+' : '−'}{naira(h.amount)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
