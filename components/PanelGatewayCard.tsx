'use client';

import { useEffect, useState } from 'react';

interface Status {
  ownerId: string;
  connected: boolean;
  publicKey: string | null;
  secretKeyLast4: string | null;
  mode: 'live' | 'test' | null;
  verifiedAt: string | null;
  enabled: boolean;
  domain: string | null;
}

// Reseller connects their own Paystack. The secret key is sent once, checked
// with Paystack, stored encrypted and never shown again.
export default function PanelGatewayCard() {
  const [st, setSt] = useState<Status | null>(null);
  const [editing, setEditing] = useState(false);
  const [pk, setPk] = useState('');
  const [sk, setSk] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` });

  const load = async () => {
    try {
      const r = await fetch('/api/panel/gateway', { headers: headers(), cache: 'no-store' });
      const d = await r.json();
      if (d.success) setSt(d);
    } catch { /* ignore */ }
  };
  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/panel/gateway', { method: 'PUT', headers: headers(), body: JSON.stringify({ publicKey: pk, secretKey: sk }) });
      const d = await r.json();
      if (d.success) {
        setSt(d);
        setEditing(false);
        setPk('');
        setSk('');
        setMsg({ ok: true, text: 'Paystack connected and checked ✓' });
      } else setMsg({ ok: false, text: d.error || 'Could not save' });
    } catch {
      setMsg({ ok: false, text: 'Network error - try again.' });
    }
    setBusy(false);
  };

  const remove = async () => {
    if (!window.confirm('Disconnect your Paystack? Your customers will pay through BestPlugMarketplace again.')) return;
    setBusy(true);
    try {
      await fetch('/api/panel/gateway', { method: 'DELETE', headers: headers() });
      await load();
      setMsg({ ok: true, text: 'Disconnected.' });
    } catch { /* ignore */ }
    setBusy(false);
  };

  if (!st) return null;
  const site = st.domain ? `https://${st.domain}` : typeof window !== 'undefined' ? window.location.origin : '';
  const webhook = st.ownerId ? `${site}/api/webhooks/paystack/${st.ownerId}` : '';

  return (
    <div className="card p-5 mb-6">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <h2 className="font-bold text-gray-800">Your Payment Gateway</h2>
          <p className="text-xs text-gray-500">Connect your own Paystack so your customers&apos; deposits go straight to your bank.</p>
        </div>
        <span
          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
            st.enabled ? 'bg-green-100 text-green-700' : st.connected ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
          }`}
        >
          {st.enabled ? 'Live' : st.connected ? 'Connected' : 'Not connected'}
        </span>
      </div>

      {st.connected && !editing ? (
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-gray-500">Paystack</span>
            <span className="font-semibold text-gray-800">
              {st.mode === 'live' ? 'Live keys' : 'Test keys'} · sk_…{st.secretKeyLast4}
            </span>
          </div>
          {!st.enabled && (
            <p className="text-xs text-blue-700 bg-blue-50 rounded-lg p-2.5">
              Keys saved and checked. Your customers will start paying through your Paystack once we switch your
              store on. Keep your prepaid balance topped up for when that happens.
            </p>
          )}
          {webhook && (
            <div className="bg-gray-50 rounded-lg p-2.5">
              <p className="text-xs font-semibold text-gray-700 mb-1">Webhook URL (paste in Paystack → Settings → API Keys &amp; Webhooks)</p>
              <div className="flex items-center gap-2">
                <code className="text-[11px] text-gray-700 break-all flex-1">{webhook}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(webhook).catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="text-xs font-semibold text-[var(--primary)] shrink-0"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button onClick={() => setEditing(true)} className="flex-1 py-2 text-sm font-semibold rounded-lg border border-gray-200 text-gray-700">
              Change keys
            </button>
            <button onClick={remove} disabled={busy} className="flex-1 py-2 text-sm font-semibold rounded-lg border border-red-200 text-red-600 disabled:opacity-50">
              Disconnect
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <ol className="text-xs text-gray-600 list-decimal pl-4 space-y-1">
            <li>Log in to your Paystack dashboard → Settings → API Keys &amp; Webhooks.</li>
            <li>Copy your Public key and Secret key and paste them below.</li>
          </ol>
          <input
            value={pk}
            onChange={(e) => setPk(e.target.value.trim())}
            placeholder="Public key (pk_live_…)"
            autoComplete="off"
            spellCheck={false}
            className="input-field text-sm font-mono"
          />
          <input
            type="password"
            value={sk}
            onChange={(e) => setSk(e.target.value.trim())}
            placeholder="Secret key (sk_live_…)"
            autoComplete="off"
            spellCheck={false}
            className="input-field text-sm font-mono"
          />
          <p className="text-[11px] text-gray-500">🔒 Your secret key is checked with Paystack, stored encrypted, and never shown again.</p>
          <div className="flex gap-2">
            {st.connected && (
              <button onClick={() => setEditing(false)} className="flex-1 py-2 text-sm font-semibold rounded-lg border border-gray-200 text-gray-700">
                Cancel
              </button>
            )}
            <button onClick={save} disabled={busy || !pk || !sk} className="flex-1 btn-primary text-sm disabled:opacity-50">
              {busy ? 'Checking…' : 'Connect Paystack'}
            </button>
          </div>
        </div>
      )}
      {msg && <p className={`text-xs mt-2 ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.text}</p>}
    </div>
  );
}
