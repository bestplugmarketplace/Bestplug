'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { totp, extractSecret } from '@/lib/totp';

// Free tool: turns a 2FA secret key (the kind delivered with some accounts)
// into the 6-digit code, like an authenticator app. Everything happens in the
// visitor's browser - the key is not stored and never leaves the page.
export default function TwoFactorToolPage() {
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const clean = extractSecret(secret);
    if (!clean) {
      setCode('');
      setError('');
      return;
    }
    let cancelled = false;
    const update = async () => {
      const now = Date.now();
      setSecondsLeft(30 - (Math.floor(now / 1000) % 30));
      try {
        const c = await totp(secret, now);
        if (!cancelled) {
          setCode(c);
          setError('');
        }
      } catch (e: any) {
        if (!cancelled) {
          setCode('');
          setError(e?.message || 'That key does not look right.');
        }
      }
    };
    update();
    const t = setInterval(update, 1000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [secret]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8">
          <div className="max-w-xl">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800 mb-1">2FA Code Generator</h1>
            <p className="text-sm text-gray-500 mb-6">
              Got a 2FA key with your account? Paste it here to get the 6-digit login code. Free to use.
            </p>

            <div className="card p-4 md:p-6">
              <label htmlFor="secret" className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                2FA secret key
              </label>
              <input
                id="secret"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="e.g. JBSW Y3DP EHPK 3PXP"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="input-field font-mono"
              />
              {error && <p className="mt-2 text-xs font-semibold text-red-700">{error}</p>}

              {code && (
                <div className="mt-5 text-center">
                  <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">Your code</p>
                  <p className="text-5xl font-mono font-bold tracking-widest text-[var(--primary)]" aria-live="polite">
                    {code.slice(0, 3)} {code.slice(3)}
                  </p>
                  <div className="h-1.5 rounded-full bg-gray-200 mt-4 overflow-hidden" aria-hidden="true">
                    <div className="h-full bg-[var(--primary)] transition-all duration-1000 ease-linear" style={{ width: `${(secondsLeft / 30) * 100}%` }} />
                  </div>
                  <p className="text-xs text-gray-500 mt-2">New code in {secondsLeft}s</p>
                  <button onClick={copy} className="btn-primary mt-4 w-full">
                    {copied ? 'Copied ✓' : 'Copy code'}
                  </button>
                </div>
              )}
            </div>

            <div className="card p-4 mt-4 text-sm text-gray-600 space-y-2">
              <p><b className="text-gray-800">Private:</b> the code is worked out on your phone. Your key is not saved and is not sent to us.</p>
              <p><b className="text-gray-800">Wrong code?</b> Check your phone&apos;s time is set to automatic. Codes depend on the clock.</p>
              <p>
                Need help logging in? Read the <Link href="/how-to-login" className="text-[var(--primary)] font-semibold">How to Login guide</Link>.
              </p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
