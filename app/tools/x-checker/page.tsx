'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { extractHandle } from '@/lib/twitterData';

type Status = 'active' | 'suspended' | 'unavailable' | 'not_found' | 'unknown';
interface Row { handle: string; status: Status; note?: string; followers?: number; posts?: number }
interface Config {
  configured: boolean;
  paidEnabled: boolean;
  batch: number;
  slow: boolean;
  loggedIn: boolean;
  prices: { status: number; visibility: number };
  free: { statusPerDay: number; visibilityPerDay: number; statusLeft: number; visibilityLeft: number };
}

const MAX_LINES = 1000;
const naira = (n: number) => '₦' + n.toLocaleString();
const newRunId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const authHeaders = (): Record<string, string> => {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}` } : {};
};

const GROUPS: { key: 'normal' | 'abnormal' | 'unknown'; label: string; cls: string; has: (s: Status) => boolean }[] = [
  { key: 'normal', label: 'Normal', cls: 'bg-green-50 text-green-700', has: (s) => s === 'active' },
  { key: 'abnormal', label: 'Abnormal', cls: 'bg-red-50 text-red-700', has: (s) => s === 'suspended' || s === 'unavailable' || s === 'not_found' },
  { key: 'unknown', label: 'Unknown', cls: 'bg-amber-50 text-amber-700', has: (s) => s === 'unknown' },
];
const STATUS_TEXT: Record<Status, string> = {
  active: 'Active', suspended: 'Suspended', unavailable: 'Unavailable', not_found: 'Not found', unknown: 'Unknown',
};
const TICK: Record<string, string> = { yes: '✅ Showing', no: '❌ Not showing', unknown: '⚠️ Could not check', skipped: '— Not tested' };

export default function XCheckerPage() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [tab, setTab] = useState<'status' | 'visibility'>('status');
  const [error, setError] = useState('');

  const loadCfg = () =>
    fetch('/api/tools/x-check', { headers: authHeaders() })
      .then((r) => r.json())
      .then((d) => d.success && setCfg(d))
      .catch(() => {});
  useEffect(() => { loadCfg(); }, []);

  // ---------- bulk status ----------
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, charged: 0 });
  const [copied, setCopied] = useState('');
  const stopRef = useRef(false);

  // Only usernames leave this page. Anything else on a line (password, email,
  // 2FA key) stays in the browser and is only used for "copy with details".
  const parsed = useMemo(() => {
    const byHandle = new Map<string, string>();
    let invalid = 0;
    for (const line of text.split('\n').slice(0, MAX_LINES * 2)) {
      if (!line.trim()) continue;
      const h = extractHandle(line);
      if (!h) { invalid++; continue; }
      const k = h.toLowerCase();
      if (!byHandle.has(k) && byHandle.size < MAX_LINES) byHandle.set(k, line.trim());
    }
    return { handles: [...byHandle.keys()], lines: byHandle, invalid };
  }, [text]);

  const count = parsed.handles.length;
  const freeLeft = cfg?.free.statusLeft ?? 0;
  const paidCost = (cfg?.prices.status ?? 0) * count;

  const run = async (paid: boolean) => {
    if (!count || running) return;
    setError('');
    setRows([]);
    setRunning(true);
    stopRef.current = false;
    const list = paid ? parsed.handles : parsed.handles.slice(0, freeLeft);
    const runId = newRunId();
    let done = 0;
    let charged = 0;
    setProgress({ done: 0, total: list.length, charged: 0 });
    try {
      const BATCH = cfg?.batch || 2;
      for (let i = 0; i < list.length && !stopRef.current; i += BATCH) {
        const res = await fetch('/api/tools/x-check/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ handles: list.slice(i, i + BATCH), paid, runId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          setError(data.insufficient ? 'Not enough wallet balance to continue. Fund your wallet and run the rest.' : data.error || 'Check failed. Try again.');
          break;
        }
        done += data.results.length;
        charged += data.charged || 0;
        setRows((prev) => [...prev, ...data.results]);
        setProgress({ done, total: list.length, charged });
      }
    } catch {
      setError('Network error. The accounts already shown were checked; run the rest again.');
    }
    setRunning(false);
    loadCfg();
  };

  const copyGroup = async (key: string, withDetails: boolean) => {
    const g = GROUPS.find((x) => x.key === key)!;
    const out = rows.filter((r) => g.has(r.status)).map((r) => (withDetails ? parsed.lines.get(r.handle.toLowerCase()) || r.handle : r.handle));
    try {
      await navigator.clipboard.writeText(out.join('\n'));
      setCopied(key + (withDetails ? '-d' : ''));
      setTimeout(() => setCopied(''), 2000);
    } catch {}
  };

  // ---------- visibility ----------
  const [vHandle, setVHandle] = useState('');
  const [vTag, setVTag] = useState('');
  const [vBusy, setVBusy] = useState(false);
  const [vResult, setVResult] = useState<any>(null);
  const [vCharged, setVCharged] = useState(0);
  const vFree = (cfg?.free.visibilityLeft ?? 0) > 0;

  const runVisibility = async () => {
    const handle = extractHandle(vHandle);
    if (!handle) { setError('Enter a valid X username.'); return; }
    setError('');
    setVResult(null);
    setVBusy(true);
    try {
      const res = await fetch('/api/tools/x-check/visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ handle, hashtag: vTag, paid: !vFree, runId: newRunId() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.insufficient ? 'Not enough wallet balance. Fund your wallet first.' : data.error || 'Check failed. Try again.');
      } else {
        setVResult(data.result);
        setVCharged(data.charged || 0);
      }
    } catch {
      setError('Network error. Try again.');
    }
    setVBusy(false);
    loadCfg();
  };

  const verdictStyle: Record<string, string> = {
    visible: 'bg-green-50 text-green-700', limited: 'bg-amber-50 text-amber-700', search_ban_likely: 'bg-red-50 text-red-700',
    inconclusive: 'bg-amber-50 text-amber-700', not_active: 'bg-red-50 text-red-700', unknown: 'bg-amber-50 text-amber-700',
  };
  const verdictLabel: Record<string, string> = {
    visible: 'Visible', limited: 'Limited', search_ban_likely: 'Search ban likely', inconclusive: 'Inconclusive', not_active: 'Not active', unknown: 'Could not check',
  };

  const tabCls = (on: boolean) =>
    `px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${on ? 'border-[var(--primary)] bg-primary-50 text-[var(--primary)]' : 'border-gray-200 text-gray-600 hover:border-[var(--primary)]'}`;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8">
          <div className="max-w-3xl">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800 mb-1">X Account Checker</h1>
            <p className="text-sm text-gray-500 mb-5">
              See which X (Twitter) accounts are active or suspended, and test whether an account shows in search and under hashtags.
            </p>

            {cfg && !cfg.configured && (
              <div className="card p-4 mb-4 text-sm font-semibold bg-amber-50 text-amber-700">This tool is not switched on yet. Please check back soon.</div>
            )}

            <div className="flex gap-2 mb-4">
              <button className={tabCls(tab === 'status')} onClick={() => { setTab('status'); setError(''); }}>Account status</button>
              <button className={tabCls(tab === 'visibility')} onClick={() => { setTab('visibility'); setError(''); }}>Shadowban &amp; hashtag</button>
            </div>

            {error && (
              <div className="card p-3 mb-4 text-sm font-semibold bg-red-50 text-red-700">
                {error} {/wallet/i.test(error) && <Link href="/fund" className="underline">Fund wallet</Link>}
              </div>
            )}

            {tab === 'status' && (
              <>
                <div className="card p-4 md:p-6">
                  <label htmlFor="accounts" className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                    Accounts, one per line{cfg?.paidEnabled ? ` (up to ${MAX_LINES.toLocaleString()})` : ''}
                  </label>
                  <textarea
                    id="accounts"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={7}
                    spellCheck={false}
                    placeholder={'username\n@username\nhttps://x.com/username\nusername:password:email'}
                    className="input-field font-mono text-sm"
                  />
                  <p className="text-xs text-gray-500 mt-2">
                    {count.toLocaleString()} account{count === 1 ? '' : 's'} found{parsed.invalid ? `, ${parsed.invalid} line${parsed.invalid === 1 ? '' : 's'} skipped (no valid username)` : ''}.
                    Only the usernames are sent for checking. Passwords and other details on a line never leave your phone.
                  </p>

                  {cfg && (
                    <div className="mt-4 flex flex-col sm:flex-row gap-2">
                      <button
                        onClick={() => run(false)}
                        disabled={running || !count || !freeLeft || !cfg.configured}
                        className="btn-secondary flex-1 disabled:opacity-50"
                      >
                        {freeLeft ? `Check ${Math.min(count || freeLeft, freeLeft)} free` : 'Free checks used today'}
                      </button>
                      {cfg.paidEnabled && (cfg.loggedIn ? (
                        <button
                          onClick={() => run(true)}
                          disabled={running || !count || !cfg.configured}
                          className="btn-primary flex-1 disabled:opacity-50"
                        >
                          {count ? `Check all ${count.toLocaleString()} for ${naira(paidCost)}` : 'Check all (paid)'}
                        </button>
                      ) : (
                        <Link href="/login" className="btn-primary flex-1 text-center">Log in for bulk checks</Link>
                      ))}
                    </div>
                  )}
                  {cfg && (
                    <p className="text-xs text-gray-500 mt-2">
                      Free: {cfg.free.statusPerDay} accounts a day ({freeLeft} left today).
                      {cfg.paidEnabled ? ` Bulk: ${naira(cfg.prices.status)} per account from your wallet. Accounts that come back Unknown are not charged.` : ' Accounts that come back Unknown do not use up your free checks.'}
                      {cfg.slow && ' Each account takes about 6 seconds, longer when other people are checking.'}
                    </p>
                  )}
                </div>

                {(running || rows.length > 0) && (
                  <div className="card p-4 md:p-6 mt-4">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <p className="text-sm font-semibold text-gray-800">
                        {running ? 'Checking...' : 'Done'} {progress.done.toLocaleString()} / {progress.total.toLocaleString()}
                        {progress.charged > 0 && <span className="text-gray-500 font-normal"> · charged {naira(progress.charged)}</span>}
                      </p>
                      {running && <button onClick={() => { stopRef.current = true; }} className="text-xs font-semibold text-red-700">Stop</button>}
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden mb-4" aria-hidden="true">
                      <div className="h-full bg-[var(--primary)] transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                    </div>

                    {GROUPS.map((g) => {
                      const items = rows.filter((r) => g.has(r.status));
                      if (!items.length) return null;
                      return (
                        <div key={g.key} className="mb-5 last:mb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${g.cls}`}>{g.label} · {items.length}</span>
                            <span className="flex gap-3 text-xs font-semibold text-[var(--primary)]">
                              <button onClick={() => copyGroup(g.key, false)}>{copied === g.key ? 'Copied ✓' : 'Copy usernames'}</button>
                              <button onClick={() => copyGroup(g.key, true)}>{copied === g.key + '-d' ? 'Copied ✓' : 'Copy full lines'}</button>
                            </span>
                          </div>
                          <ul className="divide-y divide-gray-200 text-sm max-h-72 overflow-y-auto">
                            {items.map((r) => (
                              <li key={r.handle} className="py-1.5 flex items-center justify-between gap-3">
                                <span className="font-mono text-gray-800 truncate">@{r.handle}</span>
                                <span className="text-xs text-gray-500 text-right shrink-0">
                                  {r.status === 'active'
                                    ? `${(r.followers ?? 0).toLocaleString()} followers · ${(r.posts ?? 0).toLocaleString()} posts`
                                    : r.note || STATUS_TEXT[r.status]}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {tab === 'visibility' && (
              <>
                <div className="card p-4 md:p-6 space-y-4">
                  <div>
                    <label htmlFor="vh" className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">X username</label>
                    <input id="vh" value={vHandle} onChange={(e) => setVHandle(e.target.value)} placeholder="@username" autoCapitalize="none" spellCheck={false} className="input-field" />
                  </div>
                  <div>
                    <label htmlFor="vt" className="block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">Hashtag to test (optional)</label>
                    <input id="vt" value={vTag} onChange={(e) => setVTag(e.target.value)} placeholder="#hashtag used in a recent post" autoCapitalize="none" spellCheck={false} className="input-field" />
                    <p className="text-xs text-gray-500 mt-1">Leave empty to use the first hashtag found in the account&apos;s recent posts.</p>
                  </div>
                  {cfg && !vFree && !cfg.paidEnabled ? (
                    <button disabled className="btn-primary w-full opacity-50">Free check used today. Come back tomorrow.</button>
                  ) : cfg && (vFree || cfg.loggedIn) ? (
                    <button onClick={runVisibility} disabled={vBusy || !cfg.configured} className="btn-primary w-full disabled:opacity-50">
                      {vBusy ? (cfg.slow ? 'Checking, about a minute...' : 'Checking...') : vFree ? 'Check free' : `Check for ${naira(cfg.prices.visibility)}`}
                    </button>
                  ) : (
                    <Link href="/login" className="btn-primary w-full text-center block">Log in to check more</Link>
                  )}
                  {cfg && (
                    <p className="text-xs text-gray-500">
                      Free: {cfg.free.visibilityPerDay} check a day.
                      {cfg.paidEnabled ? ` After that ${naira(cfg.prices.visibility)} per check from your wallet. If the check can't be completed you are not charged.` : ' If the check can\'t be completed it does not use up your free check.'}
                      {cfg.slow && ' This check takes 30 to 60 seconds.'}
                    </p>
                  )}
                </div>

                {vResult && (
                  <div className="card p-4 md:p-6 mt-4">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <p className="font-mono font-semibold text-gray-800">@{vResult.handle}</p>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${verdictStyle[vResult.verdict]}`}>{verdictLabel[vResult.verdict]}</span>
                    </div>
                    <p className="text-sm text-gray-600 mb-4">{vResult.summary}</p>
                    {vResult.searchLatest !== 'skipped' && (
                      <dl className="text-sm divide-y divide-gray-200">
                        <div className="py-2 flex justify-between gap-3"><dt className="text-gray-500">Search, Latest tab</dt><dd className="text-gray-800">{TICK[vResult.searchLatest]}</dd></div>
                        <div className="py-2 flex justify-between gap-3"><dt className="text-gray-500">Search, Top tab</dt><dd className="text-gray-800">{TICK[vResult.searchTop]}</dd></div>
                        {vResult.hashtagLatest !== 'skipped' ? (
                          <>
                            <div className="py-2 flex justify-between gap-3"><dt className="text-gray-500">#{vResult.hashtag}, Latest tab</dt><dd className="text-gray-800">{TICK[vResult.hashtagLatest]}</dd></div>
                            <div className="py-2 flex justify-between gap-3"><dt className="text-gray-500">#{vResult.hashtag}, Top tab</dt><dd className="text-gray-800">{TICK[vResult.hashtagTop]}</dd></div>
                          </>
                        ) : (
                          <div className="py-2 flex justify-between gap-3">
                            <dt className="text-gray-500">Hashtag</dt>
                            <dd className="text-gray-800 text-right">{vResult.hashtag ? `No post with #${vResult.hashtag} in the last 7 days` : 'No hashtag in recent posts'}</dd>
                          </div>
                        )}
                        {vResult.lastPostAgeDays !== null && (
                          <div className="py-2 flex justify-between gap-3"><dt className="text-gray-500">Last own post</dt><dd className="text-gray-800">{vResult.lastPostAgeDays === 0 ? 'Today' : `${vResult.lastPostAgeDays} day${vResult.lastPostAgeDays === 1 ? '' : 's'} ago`}</dd></div>
                        )}
                      </dl>
                    )}
                    {vCharged > 0 && <p className="text-xs text-gray-500 mt-3">Charged {naira(vCharged)}.</p>}
                  </div>
                )}

                <div className="card p-4 mt-4 text-sm text-gray-600 space-y-2">
                  <p><b className="text-gray-800">For a reliable result:</b> the account should have posted in the last 3 days.</p>
                  <p><b className="text-gray-800">This is an estimate.</b> X does not publish shadowban status. We test what X&apos;s own search returns for the account from the outside.</p>
                  <p><b className="text-gray-800">Top tab:</b> not showing in Top is normal for posts with little engagement. Not showing in Latest is the real warning sign.</p>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
