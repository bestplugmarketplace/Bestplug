'use client';
import { useState, useEffect } from 'react';
import Navbar from '@/components/Navbar';
import WelcomeTour from '@/components/WelcomeTour';
import Sidebar from '@/components/Sidebar';
import Link from 'next/link';
import CollapsibleSection from '@/components/CollapsibleSection';
import HomeProductFeed from '@/components/HomeProductFeed';
import QuickReorder from '@/components/QuickReorder';
import DailyCheckIn from '@/components/DailyCheckIn';
import { formatNaira } from '@/lib/money';

interface Activity {
  _id: string;
  type: string;
  description: string;
  amount: number;
  status: string;
  metadata?: any;
  createdAt: string;
}

interface RecentNumber {
  activationId: string;
  description: string;
  createdAt: string;
}

const TYPE_ICON: Record<string, string> = {
  virtual_number: '📞',
  smm: '🚀',
  account_purchase: '📱',
  wallet_fund: '💳',
  refund: '↩️',
  withdrawal: '🏦',
  transfer: '🔁',
};

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function NumberStatusRow({ number }: { number: RecentNumber }) {
  const [status, setStatus] = useState<'loading' | 'pending' | 'completed' | 'cancelled' | 'released' | 'unknown' | 'error'>('loading');
  const [sms, setSms] = useState<string | null>(null);

  const checkStatus = async () => {
    setStatus('loading');
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`/api/numbers/provider2/sms?id=${number.activationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setStatus(data.status);
        setSms(data.sms || null);
      } else {
        setStatus('error');
      }
    } catch {
      setStatus('error');
    }
  };

  useEffect(() => {
    checkStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const badge: Record<string, string> = {
    loading: 'bg-gray-100 text-gray-600',
    pending: 'bg-amber-50 text-amber-700',
    completed: 'bg-green-50 text-green-700',
    cancelled: 'bg-red-50 text-red-700',
    released: 'bg-gray-100 text-gray-500',
    unknown: 'bg-gray-100 text-gray-500',
    error: 'bg-red-50 text-red-700',
  };

  return (
    <div className="card p-4 flex items-center justify-between">
      <div>
        <p className="text-gray-800 font-semibold">{number.description}</p>
        <p className="text-gray-400 text-xs">{timeAgo(number.createdAt)}</p>
        {sms && <p className="text-green-600 text-sm font-mono mt-1">Code: {sms}</p>}
      </div>
      <div className="flex items-center gap-3">
        <span className={`text-xs font-semibold px-2 py-1 rounded-full ${badge[status]}`}>
          {status === 'loading' ? 'checking...' : status}
        </span>
        {status !== 'loading' && (
          <button onClick={checkStatus} className="text-gray-400 hover:text-[var(--primary)] text-xs">
            ↻
          </button>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [balance, setBalance] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const [recentNumbers, setRecentNumbers] = useState<RecentNumber[]>([]);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem('hide-balance') === '1');
    } catch { /* ignore */ }
    const token = localStorage.getItem('token');
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    fetch('/api/wallet/balance', { headers })
      .then((r) => r.json())
      .then((d) => typeof d.balance === 'number' && setBalance(d.balance))
      .catch(() => {});
    fetch('/api/dashboard/stats', { headers })
      .then((r) => r.json())
      .then((d) => d.success && setRecentNumbers(d.recentNumbers || []))
      .catch(() => {});
  }, []);

  const toggleHidden = () => {
    setHidden((h) => {
      try {
        localStorage.setItem('hide-balance', h ? '0' : '1');
      } catch { /* ignore */ }
      return !h;
    });
  };

  const actions = [
    { href: '/accounts', label: 'Logs', d: 'M12 2 2 7l10 5 10-5zm-8.6 9.3L12 15.6l8.6-4.3L22 12l-10 5-10-5zm0 5L12 20.6l8.6-4.3L22 17l-10 5-10-5z' },
    { href: '/smm', label: 'Boost', d: 'M3 17 9 11l4 4 8-8M15 7h6v6' , stroke: true },
    { href: '/numbers', label: 'SMS OTP', d: 'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8l-4 4V5a1 1 0 0 1 1-1z', stroke: true },
    { href: '/premium', label: 'TG Premium', d: 'm3 8 4 4 5-6 5 6 4-4-2 11H5z', stroke: true },
    { href: '/referrals', label: 'Refer', d: 'M15 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M8.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19 8v6M22 11h-6', stroke: true },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <WelcomeTour />
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8">
          <div className="max-w-2xl">
            <div className="rounded-2xl p-4 mb-4 text-white bg-gradient-to-br from-[var(--primary)] to-indigo-600 shadow-lg">
              <div className="flex items-center justify-between">
                <button onClick={toggleHidden} className="flex items-center gap-2 text-sm text-white/85" aria-label={hidden ? 'Show balance' : 'Hide balance'}>
                  Wallet balance <span className="text-base">{hidden ? '🙈' : '👁'}</span>
                </button>
                <Link href="/history" className="text-sm text-white/85">🕘 History</Link>
              </div>
              <div className="flex items-center justify-between gap-3 mt-1.5">
                <p className="text-3xl font-extrabold tracking-tight">{balance === null ? '…' : hidden ? '₦ ••••••' : formatNaira(balance)}</p>
                <Link href="/fund" className="shrink-0 text-sm font-bold px-4 py-2.5 rounded-xl bg-white text-[var(--primary)] shadow">+ Add money</Link>
              </div>
            </div>

            <div className="card rounded-2xl p-3 mb-4 grid grid-cols-5 gap-1">
              {actions.map((a) => (
                <Link key={a.href} href={a.href} className="flex flex-col items-center gap-1.5 py-1.5">
                  <span className="w-11 h-11 rounded-xl bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-[var(--primary)] flex items-center justify-center">
                    <svg viewBox="0 0 24 24" className="w-5 h-5" fill={a.stroke ? 'none' : 'currentColor'} stroke={a.stroke ? 'currentColor' : 'none'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={a.d} />
                    </svg>
                  </span>
                  <span className="text-[11px] font-medium text-gray-700 text-center leading-tight truncate w-full">{a.label}</span>
                </Link>
              ))}
            </div>

            <DailyCheckIn onReward={(b) => setBalance(b)} />
            <QuickReorder />

            {recentNumbers.length > 0 && (
              <CollapsibleSection title="Live Numbers (last 24h)" storageKey="live-numbers" defaultOpen={true}>
                <div className="space-y-3">
                  {recentNumbers.map((n) => (
                    <NumberStatusRow key={n.activationId} number={n} />
                  ))}
                </div>
              </CollapsibleSection>
            )}

            <HomeProductFeed />
          </div>
        </main>
      </div>
    </div>
  );
}
