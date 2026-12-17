'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

interface RiskFlag {
  _id: string;
  userId: { _id: string; name: string; email: string; suspended: boolean } | null;
  type: string;
  severity: 'low' | 'medium' | 'high';
  reason: string;
  metadata?: Record<string, any>;
  status: 'open' | 'dismissed' | 'actioned';
  createdAt: string;
}

const SEVERITY_STYLE: Record<RiskFlag['severity'], string> = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-amber-100 text-amber-800',
  high: 'bg-red-100 text-red-800',
};

const TYPE_LABEL: Record<string, string> = {
  repeated_failed_login: 'Repeated Failed Login',
  disposable_email_signup: 'Disposable Email Signup',
  multi_account_same_ip: 'Multiple Accounts, Same IP',
  large_first_deposit: 'Large First Deposit',
  rapid_repeated_deposits: 'Rapid Repeated Deposits',
};

const STATUS_TABS: { value: 'open' | 'dismissed' | 'actioned' | 'all'; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'actioned', label: 'Actioned' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

export default function AdminRiskFlagsPage() {
  const [flags, setFlags] = useState<RiskFlag[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'open' | 'dismissed' | 'actioned' | 'all'>('open');
  const [busyId, setBusyId] = useState<string | null>(null);

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
  };

  const load = async () => {
    try {
      setLoading(true);
      setError('');
      const qs = tab === 'all' ? '' : `?status=${tab}`;
      const res = await fetch(`/api/admin/risk-flags${qs}`, { headers: authHeaders() });
      const data = await res.json();
      if (data.success) {
        setFlags(data.flags);
        setOpenCount(data.openCount);
      } else {
        setError(data.error || 'Failed to load risk flags');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const updateStatus = async (id: string, status: 'dismissed' | 'actioned') => {
    setBusyId(id);
    try {
      await fetch(`/api/admin/risk-flags/${id}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status }),
      });
      load();
    } catch (err) {
      console.error('Failed to update flag:', err);
    } finally {
      setBusyId(null);
    }
  };

  const suspendUser = async (userId: string, flagId: string) => {
    if (!confirm('Suspend this user for fraud/risk review?')) return;
    setBusyId(flagId);
    try {
      await fetch('/api/admin/suspend', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ userId, suspended: true, reason: 'Suspended from a fraud/risk flag review' }),
      });
      await updateStatus(flagId, 'actioned');
    } catch (err) {
      console.error('Failed to suspend user:', err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 pt-8">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-2xl font-bold text-gray-800">
          Fraud / Risk Flags {openCount > 0 && <span className="text-red-600">({openCount} open)</span>}
        </h1>
        <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-800">
          &larr; Admin Home
        </Link>
      </div>
      <p className="text-sm text-gray-500 mb-6">
        Automatic signals from signups, logins, and deposits - nothing here blocks a user automatically.
        Review each and dismiss it or take action.
      </p>

      <div className="flex gap-2 mb-6">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              tab === t.value ? 'bg-[var(--primary)] text-white' : 'bg-white border border-gray-300 text-gray-600 hover:border-[var(--primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-500 mb-4">{error}</p>}

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : flags.length === 0 ? (
        <p className="text-sm text-gray-500">Nothing here.</p>
      ) : (
        <div className="space-y-3">
          {flags.map((flag) => (
            <div key={flag._id} className="bg-white border border-gray-200 rounded-xl p-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full ${SEVERITY_STYLE[flag.severity]}`}>
                      {flag.severity.toUpperCase()}
                    </span>
                    <span className="text-xs font-semibold text-gray-500">
                      {TYPE_LABEL[flag.type] || flag.type}
                    </span>
                    {flag.status !== 'open' && (
                      <span className="text-xs font-semibold text-gray-400">({flag.status})</span>
                    )}
                  </div>
                  <p className="text-sm text-gray-800 font-medium mb-1">{flag.reason}</p>
                  {flag.userId ? (
                    <p className="text-xs text-gray-500">
                      {flag.userId.name} &middot; {flag.userId.email}
                      {flag.userId.suspended && <span className="ml-2 text-red-600 font-semibold">Already suspended</span>}
                    </p>
                  ) : (
                    <p className="text-xs text-gray-400">User no longer exists</p>
                  )}
                  <p className="text-xs text-gray-400 mt-1">{new Date(flag.createdAt).toLocaleString()}</p>
                </div>

                {flag.status === 'open' && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => updateStatus(flag._id, 'dismissed')}
                      disabled={busyId === flag._id}
                      className="text-xs font-semibold px-3 py-2 rounded-lg border border-gray-300 text-gray-600 hover:border-gray-400 disabled:opacity-50"
                    >
                      Dismiss
                    </button>
                    {flag.userId && !flag.userId.suspended && (
                      <button
                        onClick={() => suspendUser(flag.userId!._id, flag._id)}
                        disabled={busyId === flag._id}
                        className="text-xs font-semibold px-3 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Suspend User
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
