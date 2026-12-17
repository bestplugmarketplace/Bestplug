'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

interface WithdrawalRow {
  _id: string;
  userId: { name: string; email: string } | null;
  amount: number;
  source: 'seller' | 'panel';
  bankName: string;
  accountNumber: string;
  accountName: string;
  status: 'pending' | 'paid' | 'rejected';
  createdAt: string;
}

export default function AdminWithdrawalsPage() {
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
  };

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/withdrawals', { headers: authHeaders() });
    const data = await res.json();
    if (data.success) setWithdrawals(data.withdrawals);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (id: string, action: 'approve' | 'reject') => {
    let rejectionReason = '';
    if (action === 'reject') {
      rejectionReason = window.prompt('Reason for rejection (amount will be refunded to their seller wallet):') || '';
    } else if (!window.confirm("Mark as paid? Only do this AFTER you've actually sent the money manually.")) {
      return;
    }
    setActingId(id);
    await fetch(`/api/admin/withdrawals/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ action, rejectionReason }),
    });
    setActingId(null);
    load();
  };

  const pending = withdrawals.filter((w) => w.status === 'pending');
  const reviewed = withdrawals.filter((w) => w.status !== 'pending');

  return (
    <div className="max-w-3xl mx-auto p-4 pt-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Withdrawal Payout Queue</h1>
        <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-800">
          ← Admin Home
        </Link>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : (
        <>
          <h2 className="font-semibold text-gray-700 mb-3">Pending ({pending.length})</h2>
          {pending.length === 0 ? (
            <p className="text-sm text-gray-400 mb-6">Nothing pending.</p>
          ) : (
            <div className="space-y-3 mb-8">
              {pending.map((w) => (
                <div key={w._id} className="border border-gray-200 rounded-xl p-4 bg-white">
                  <p className="font-semibold text-gray-800">
                    {w.userId?.name || 'Unknown'} - ₦{w.amount.toLocaleString()}{' '}
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${w.source === 'panel' ? 'bg-indigo-100 text-indigo-700' : 'bg-green-100 text-green-700'}`}>
                      {w.source === 'panel' ? '🖥️ Panel' : '🏪 Seller'}
                    </span>
                  </p>
                  <p className="text-xs text-gray-400 mb-1">{w.userId?.email} · {new Date(w.createdAt).toLocaleString()}</p>
                  <p className="text-sm text-gray-600 mb-2">{w.bankName} · {w.accountNumber} · {w.accountName}</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => act(w._id, 'approve')}
                      disabled={actingId === w._id}
                      className="bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
                    >
                      Mark Paid
                    </button>
                    <button
                      onClick={() => act(w._id, 'reject')}
                      disabled={actingId === w._id}
                      className="bg-red-100 hover:bg-red-200 text-red-700 text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
                    >
                      Reject (refund)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h2 className="font-semibold text-gray-700 mb-3">Reviewed</h2>
          {reviewed.length === 0 ? (
            <p className="text-sm text-gray-400">None yet.</p>
          ) : (
            <div className="space-y-2">
              {reviewed.map((w) => (
                <div key={w._id} className="border border-gray-100 rounded-lg p-3 text-sm flex justify-between items-center">
                  <div>
                    <span className="font-semibold text-gray-700">{w.userId?.name || 'Unknown'}</span>
                    <span className="text-gray-400 ml-2">₦{w.amount.toLocaleString()}</span>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full ${w.status === 'paid' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {w.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
