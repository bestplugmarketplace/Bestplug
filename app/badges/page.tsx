'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  target: number;
  current: number;
  earned: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  purchases: 'Purchases',
  referrals: 'Referrals',
  longevity: 'Membership',
  wallet: 'Wallet',
  spending: 'Spending',
  reviews: 'Reviews',
  trust: 'Trust & Safety',
  tiers: 'Loyalty Tiers',
};

function formatProgress(badge: Badge) {
  if (badge.category === 'spending') {
    return `₦${badge.current.toLocaleString()} / ₦${badge.target.toLocaleString()}`;
  }
  if (badge.category === 'longevity') {
    return `${badge.current} / ${badge.target} days`;
  }
  return `${badge.current} / ${badge.target}`;
}

export default function AchievementsPage() {
  const [badges, setBadges] = useState<Badge[]>([]);
  const [earnedCount, setEarnedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/badges', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setBadges(data.badges);
          setEarnedCount(data.earnedCount);
        } else {
          setError(data.error || 'Failed to load achievements');
        }
      })
      .catch(() => setError('Network error'))
      .finally(() => setLoading(false));
  }, []);

  const categories = Array.from(new Set(badges.map((b) => b.category)));

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-6 md:p-8">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
            ← Back to Dashboard
          </Link>

          <div className="bg-gradient-to-r from-[#22c55e] to-[var(--primary-dark)] rounded-2xl p-6 text-center text-white mb-8">
            <h1 className="text-2xl font-bold mb-1">🏅 Achievements</h1>
            <p className="text-white/90 text-sm">
              {loading ? 'Loading...' : `${earnedCount} of ${badges.length} unlocked`}
            </p>
          </div>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--primary)]"></div>
            </div>
          ) : (
            categories.map((category) => (
              <div key={category} className="mb-8">
                <h2 className="text-lg font-bold text-gray-800 mb-4">{CATEGORY_LABELS[category] || category}</h2>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {badges
                    .filter((b) => b.category === category)
                    .map((badge) => {
                      const pct = Math.min(100, Math.round((badge.current / badge.target) * 100));
                      return (
                        <div
                          key={badge.id}
                          className={`card p-5 ${badge.earned ? '' : 'opacity-70'}`}
                        >
                          <div className="flex items-start gap-3 mb-2">
                            <span className={`text-3xl ${badge.earned ? '' : 'grayscale'}`}>{badge.icon}</span>
                            <div className="flex-1">
                              <h3 className="font-bold text-gray-800">{badge.name}</h3>
                              <p className="text-xs text-gray-500">{badge.description}</p>
                            </div>
                            {badge.earned && <span className="text-green-500 text-lg" aria-label="Earned">✓</span>}
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2 mb-1 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${badge.earned ? 'bg-green-500' : 'bg-[var(--primary)]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="text-xs text-gray-400">{formatProgress(badge)}</p>
                        </div>
                      );
                    })}
                </div>
              </div>
            ))
          )}
        </main>
      </div>
    </div>
  );
}
