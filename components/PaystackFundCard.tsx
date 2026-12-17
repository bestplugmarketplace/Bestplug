'use client';

import { useEffect, useState } from 'react';

const QUICK = [1000, 2000, 5000, 10000];

// Card/transfer funding through the store's own Paystack. Shows only for
// customers of a reseller whose gateway is switched on.
export default function PaystackFundCard({ onCredited, onAvailable }: { onCredited?: (balance: number) => void; onAvailable?: (on: boolean) => void }) {
  const [available, setAvailable] = useState(false);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` });

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/wallet/paystack/config', { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setAvailable(!!d.available);
        onAvailable?.(!!d.available);
      })
      .catch(() => {});

    // Back from Paystack: confirm and credit.
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('reference') || params.get('trxref');
    if (ref && ref.startsWith('SSP-')) {
      setBusy(true);
      setMsg({ ok: true, text: 'Confirming your payment…' });
      const confirm = async (tries: number): Promise<void> => {
        const r = await fetch('/api/wallet/paystack/confirm', { method: 'POST', headers: headers(), body: JSON.stringify({ reference: ref }) });
        const d = await r.json().catch(() => ({}));
        if (d.success) {
          setMsg({ ok: true, text: `✅ ₦${Number(d.amount).toLocaleString()} added to your wallet.` });
          onCredited?.(d.newBalance);
        } else if (d.pending && tries > 0) {
          await new Promise((res) => setTimeout(res, 3000));
          return confirm(tries - 1);
        } else {
          setMsg({ ok: false, text: d.error || 'Could not confirm the payment. If you were charged, it will be added shortly.' });
        }
      };
      confirm(3).finally(() => {
        setBusy(false);
        window.history.replaceState(null, '', window.location.pathname);
      });
    }
  }, []);

  const pay = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/wallet/paystack/start', { method: 'POST', headers: headers(), body: JSON.stringify({ amount: Number(amount) }) });
      const d = await r.json();
      if (d.success && d.url) {
        window.location.href = d.url;
        return;
      }
      setMsg({ ok: false, text: d.error || 'Could not start payment' });
    } catch {
      setMsg({ ok: false, text: 'Network error - try again.' });
    }
    setBusy(false);
  };

  if (!available && !msg) return null;

  return (
    <div className="card p-6 md:p-8 max-w-2xl mb-6">
      <h2 className="font-bold text-gray-800 mb-1">Pay with Card / Bank Transfer</h2>
      <p className="text-xs text-gray-500 mb-4">Secured by Paystack. Your wallet is credited as soon as the payment is confirmed.</p>
      {available && (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setAmount(String(q))}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${
                  amount === String(q) ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'border-gray-200 text-gray-700'
                }`}
              >
                ₦{q.toLocaleString()}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min={100}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (₦)"
              className="input-field flex-1 min-w-0"
            />
            <button onClick={pay} disabled={busy || Number(amount) < 100} className="btn-primary px-5 disabled:opacity-50">
              {busy ? '…' : 'Pay'}
            </button>
          </div>
        </>
      )}
      {msg && <p className={`text-sm mt-3 ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.text}</p>}
    </div>
  );
}
