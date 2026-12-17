'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isMainStoreHost } from '@/lib/mainStoreHost';

// "Earn with us" + free tools. Main store only: a child panel's own homepage
// shouldn't advertise BestPlugMarketplace's referral or reseller programmes.
// Figures here must match app/referrals/page.tsx and lib/referralCommission.ts.
const CARDS = [
  {
    href: '/referrals',
    icon: '🤝',
    title: 'Refer & earn 10%',
    text: 'Share your code. You get 10% of what your friends spend during their first 60 days.',
    cta: 'Get your code',
  },
  {
    href: '/panel',
    icon: '🏪',
    title: 'Start your own store',
    text: 'Run a child panel on your own domain with your logo, colours and prices. You keep the difference on every sale.',
    cta: 'See child panels',
  },
  {
    href: '/developers',
    icon: '🧩',
    title: 'Reseller API',
    text: 'Connect your own bot, script or site with your personal API key. Anything on the site works through the API.',
    cta: 'Read the docs',
  },
  {
    href: '/tools/2fa',
    icon: '🔐',
    title: 'Free 2FA code tool',
    text: 'Paste a 2FA key and get the login code instantly. Works in your browser; no account needed.',
    cta: 'Open the tool',
  },
];

export default function HomeEarn() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(isMainStoreHost()), []);
  if (!show) return null;

  return (
    <section id="earn" className="py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2 text-center">Earn with BestPlugMarketplace</h2>
        <p className="text-gray-600 text-center mb-10">For referrers, resellers and developers.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CARDS.map((c) => (
            <Link href={c.href} key={c.href} className="card p-5 block">
              <p className="text-3xl mb-2">{c.icon}</p>
              <h3 className="font-bold text-gray-800 mb-1">{c.title}</h3>
              <p className="text-sm text-gray-600 mb-3">{c.text}</p>
              <span className="text-sm font-semibold text-[var(--primary)]">{c.cta} →</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
