'use client';
import { useState, useEffect } from 'react';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

interface Friend { email: string; joinedAt: string; active: boolean; earned: number }
interface Data {
  referralCode: string;
  referredCount: number;
  activeCount: number;
  commissionCount: number;
  totalEarned: number;
  friends: Friend[];
}

const naira = (n: number) => `₦${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export default function ReferralsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState('');
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    // The panel's own domain for panel customers, never a hardcoded one.
    setOrigin(window.location.origin);
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }
    fetch('/api/account/referrals', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => d.success && setData(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const link = data?.referralCode && origin ? `${origin}/register?ref=${data.referralCode}` : '';
  const shareText = `Get virtual numbers, social media boosting, logs and Telegram Premium in one wallet. Join with my link: ${link}`;

  const copy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(''), 1800);
  };
  const shareOther = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'BestPlugMarketplace', text: shareText, url: link });
        return;
      } catch { /* closed */ }
    }
    copy(shareText, 'text');
  };

  const stats = [
    { label: 'Total Invited', value: String(data?.referredCount ?? 0), sub: 'Signed up with your link', icon: '👥', cls: 'text-blue-500' },
    { label: 'Earning Now', value: String(data?.activeCount ?? 0), sub: 'Joined in the last 60 days', icon: '✅', cls: 'text-emerald-500' },
    { label: 'Commissions', value: String(data?.commissionCount ?? 0), sub: 'Purchases you earned on', icon: '🧾', cls: 'text-amber-500' },
    { label: 'Total Earned', value: naira(data?.totalEarned ?? 0), sub: 'Paid straight to wallet', icon: '💰', cls: 'text-emerald-500', hl: true },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8">
          <div className="max-w-2xl">
            <div className="rounded-3xl p-5 mb-5 border border-[color-mix(in_srgb,var(--primary)_30%,transparent)] bg-gradient-to-br from-[color-mix(in_srgb,var(--primary)_16%,transparent)] to-transparent">
              <p className="text-[10px] font-bold tracking-widest text-[var(--primary)] mb-1">REFER &amp; EARN</p>
              <h1 className="text-2xl font-extrabold text-gray-800 leading-tight">Earn 10% when friends shop</h1>
              <p className="text-sm text-gray-600 mt-2">
                Share your link. Every time a friend you invited buys anything in their first <b>60 days</b>,{' '}
                <span className="text-emerald-600 font-semibold">10% is credited instantly</span> to your wallet - ready to spend right away.
              </p>

              {loading ? (
                <div className="h-11 rounded-xl bg-gray-200 animate-pulse mt-4" />
              ) : !data ? (
                <p className="text-sm text-gray-500 mt-4">Log in to get your referral link.</p>
              ) : (
                <>
                  <div className="flex gap-2 mt-4">
                    <input readOnly value={link} className="input-field rounded-xl text-xs font-mono flex-1 min-w-0" onFocus={(e) => e.target.select()} />
                    <button onClick={() => copy(link, 'link')} className="px-3.5 rounded-xl bg-[var(--primary)] text-white text-sm font-bold shrink-0">
                      {copied === 'link' ? '✓ Copied' : '⧉ Copy Link'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    <button onClick={() => copy(data.referralCode, 'code')} className="py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 truncate px-2">
                      {copied === 'code' ? '✓ Copied' : `🎟 ${data.referralCode}`}
                    </button>
                    <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="py-2 rounded-xl border border-gray-200 text-xs font-semibold text-emerald-600 text-center">
                      WhatsApp
                    </a>
                    <a
                      href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Get numbers, boosting, logs and Telegram Premium in one wallet')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 rounded-xl border border-gray-200 text-xs font-semibold text-sky-600 text-center"
                    >
                      Telegram
                    </a>
                  </div>
                  <button onClick={shareOther} className="w-full mt-2 py-2 text-xs font-semibold text-gray-500">
                    {copied === 'text' ? '✓ Message copied' : '↗ Share via another app'}
                  </button>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 mb-5">
              {stats.map((s) => (
                <div
                  key={s.label}
                  className={`rounded-2xl p-4 border ${s.hl ? 'border-emerald-300 bg-emerald-50' : 'card border-gray-200'}`}
                >
                  <div className="flex items-center justify-between">
                    <p className={`text-xs ${s.hl ? 'text-emerald-700' : 'text-gray-500'}`}>{s.label}</p>
                    <span className={s.cls}>{s.icon}</span>
                  </div>
                  <p className={`text-2xl font-extrabold mt-1.5 ${s.hl ? 'text-emerald-600' : 'text-gray-800'}`}>{s.value}</p>
                  <p className={`text-[11px] mt-0.5 ${s.hl ? 'text-emerald-600' : 'text-gray-400'}`}>{s.sub}</p>
                </div>
              ))}
            </div>

            <div className="card rounded-2xl p-5 mb-5">
              <h2 className="font-bold text-gray-800 mb-4">🛡 How It Works</h2>
              <ol className="space-y-4">
                {[
                  ['Share your link', 'Send it on WhatsApp, Telegram, your status or anywhere. Friends sign up with it.'],
                  ['They shop, you earn 10%', 'On every purchase they make in their first 60 days - numbers, boosting, logs, premium.'],
                  ['Instant spendable credit', 'Your 10% lands in your wallet straight away.'],
                ].map(([t, d], i) => (
                  <li key={t} className="flex gap-3">
                    <span className="w-7 h-7 rounded-full bg-[color-mix(in_srgb,var(--primary)_15%,transparent)] text-[var(--primary)] text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                    <p className="text-sm text-gray-600">
                      <b className="text-gray-800">{t}:</b> {d}
                    </p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="card rounded-2xl p-5 mb-10">
              <h2 className="font-bold text-gray-800">Invited Friends ({data?.referredCount ?? 0})</h2>
              <p className="text-xs text-gray-400 mb-3">Emails are partly hidden to protect privacy.</p>
              {!data?.friends?.length ? (
                <p className="text-sm text-gray-400 text-center py-6">No one yet - share your link to start earning.</p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {data.friends.map((f, i) => (
                    <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-mono text-gray-800 truncate">{f.email}</p>
                        <p className="text-[11px] text-gray-400">Joined {new Date(f.joinedAt).toLocaleDateString()}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-emerald-600">{naira(f.earned)}</p>
                        <span className={`text-[10px] font-semibold ${f.active ? 'text-emerald-600' : 'text-gray-400'}`}>{f.active ? '● Earning' : 'Window ended'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
