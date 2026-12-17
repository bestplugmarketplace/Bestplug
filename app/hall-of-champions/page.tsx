'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

interface LeaderboardEntry {
  rank: number;
  maskedName: string;
  totalSpent: number;
  transactionCount: number;
}

const RANK_STYLE = [
  { border: 'border-yellow-400', bg: 'bg-yellow-50', icon: '🏆' }, // 1st
  { border: 'border-gray-300', bg: 'bg-gray-50', icon: '🥈' }, // 2nd
  { border: 'border-green-300', bg: 'bg-green-50', icon: '🥉' }, // 3rd
];

export default function HallOfChampionsPage() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [monthLabel, setMonthLabel] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/leaderboard', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setEntries(data.leaderboard);
          setMonthLabel(data.monthLabel);
        } else {
          setError(data.error || 'Failed to load leaderboard');
        }
      })
      .catch(() => setError('Network error'))
      .finally(() => setLoading(false));
  }, []);

  const topThree = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 max-w-2xl mx-auto w-full">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
            ← Back to Dashboard
          </Link>

          <div className="bg-gradient-to-r from-[#22c55e] to-[var(--primary-dark)] rounded-2xl p-6 text-center text-white mb-6">
            <h1 className="text-2xl font-bold mb-1">🏆 Hall of Champions</h1>
            <p className="text-white/90 text-sm">Top spenders {monthLabel && `- ${monthLabel}`}</p>
            <p className="text-white/80 text-xs mt-2">
              Top 3 win a prize at the end of the month, awarded personally by our team.
            </p>
          </div>

          {loading ? (
            <p className="text-center text-gray-500 py-10">Loading leaderboard...</p>
          ) : error ? (
            <p className="text-center text-red-500 py-10">{error}</p>
          ) : entries.length === 0 ? (
            <div className="card text-center py-10">
              <p className="text-gray-500 mb-4">No purchases yet this month - be the first on the board!</p>
              <Link href="/accounts" className="btn-primary inline-block px-6 py-2">
                Start Shopping
              </Link>
            </div>
          ) : (
            <>
              {topThree.length > 0 && (
                <div className="grid grid-cols-3 gap-3 mb-6">
                  {topThree.map((entry) => {
                    const style = RANK_STYLE[entry.rank - 1];
                    return (
                      <div
                        key={entry.rank}
                        className={`card p-3 text-center border-2 ${style.border} ${style.bg} ${entry.rank === 1 ? 'scale-105' : ''}`}
                      >
                        <div className="text-2xl mb-1">{style.icon}</div>
                        <p className="text-gray-800 font-bold text-sm truncate">{entry.maskedName}</p>
                        <p className="text-[var(--primary)] font-bold text-sm">₦{entry.totalSpent.toLocaleString()}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {rest.length > 0 && (
                <div className="card divide-y divide-gray-100">
                  {rest.map((entry) => (
                    <div key={entry.rank} className="flex items-center justify-between p-4">
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-full bg-gray-100 text-gray-500 text-xs font-bold flex items-center justify-center">
                          {entry.rank}
                        </span>
                        <div>
                          <p className="text-gray-800 font-semibold text-sm">{entry.maskedName}</p>
                          <p className="text-gray-400 text-xs">{entry.transactionCount} transaction{entry.transactionCount !== 1 ? 's' : ''}</p>
                        </div>
                      </div>
                      <span className="text-[var(--primary)] font-bold text-sm">₦{entry.totalSpent.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
