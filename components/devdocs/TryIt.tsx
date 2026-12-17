'use client';

import { useState } from 'react';

// Checks an API key against /api/wallet/balance from the browser. The key is
// only sent to this site and is never stored.
export default function TryIt() {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async () => {
    const k = key.trim();
    if (!k) return;
    setBusy(true);
    setOut(null);
    try {
      const res = await fetch('/api/wallet/balance', { headers: { Authorization: `Bearer ${k}` }, cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      setOut({
        ok: res.ok,
        text: `HTTP ${res.status}\n${JSON.stringify(data, null, 2)}`,
      });
    } catch {
      setOut({ ok: false, text: 'Network error. Check your connection and try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()}
          placeholder="bestplug_..."
          autoComplete="off"
          spellCheck={false}
          className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono bg-white text-gray-800"
        />
        <button
          type="button"
          onClick={run}
          disabled={busy || !key.trim()}
          className="btn-primary px-4 text-sm disabled:opacity-50"
        >
          {busy ? 'Testing…' : 'Send'}
        </button>
      </div>
      <p className="text-[11px] text-gray-500 mt-1.5">
        Calls <code>GET /api/wallet/balance</code> with your key. Nothing is saved.
      </p>
      {out && (
        <pre
          className={`mt-3 text-xs rounded-lg p-3 overflow-x-auto ${
            out.ok ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {out.text}
        </pre>
      )}
    </div>
  );
}
