'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

// Phone bottom bar: Home, Orders, a raised "+" that opens the All Services
// sheet, Wallet and Profile.

const Icon = ({ d, className = '' }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`w-6 h-6 ${className}`} fill="currentColor" aria-hidden="true">
    <path d={d} />
  </svg>
);

const ICONS = {
  home: 'M12 3.2 2.8 11a1 1 0 0 0 .65 1.76H5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-7.24h1.55A1 1 0 0 0 21.2 11z',
  orders: 'M7 7V6a5 5 0 0 1 10 0v1h2a1 1 0 0 1 1 1l-1 12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 8a1 1 0 0 1 1-1zm2 0h6V6a3 3 0 0 0-6 0z',
  wallet: 'M4 6a3 3 0 0 1 3-3h10a2 2 0 0 1 2 2v1h.5A1.5 1.5 0 0 1 21 7.5v11a2.5 2.5 0 0 1-2.5 2.5h-12A3.5 3.5 0 0 1 3 17.5V7a3 3 0 0 1 1-1zm3-1a1 1 0 0 0 0 2h10V5zm10 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3',
  profile: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9m0 2c-4.4 0-8 2.24-8 5v1a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1c0-2.76-3.6-5-8-5',
};

interface Service {
  href: string;
  title: string;
  sub: string;
  icon: ReactNode;
  tint: string;
}

const SERVICES: Service[] = [
  { href: '/accounts', title: 'Buy Logs', sub: 'Verified accounts', icon: '🗂️', tint: 'bg-blue-500/15' },
  { href: '/numbers', title: 'SMS OTP', sub: 'USA & more numbers', icon: '💬', tint: 'bg-emerald-500/15' },
  { href: '/premium', title: 'Premium & Coins', sub: 'Telegram, TikTok, games', icon: '👑', tint: 'bg-sky-500/15' },
  { href: '/smm', title: 'Boost Socials', sub: 'Followers & views', icon: '🚀', tint: 'bg-indigo-500/15' },
  { href: '/referrals', title: 'Refer & Earn', sub: 'Earn on every referral', icon: '🎁', tint: 'bg-amber-500/15' },
  { href: '/panel', title: 'Become a Reseller', sub: 'Your own branded store', icon: '🏪', tint: 'bg-pink-500/15' },
  { href: '/tools/2fa', title: 'Free Tools', sub: '2FA, X checker & more', icon: '🧰', tint: 'bg-green-500/15' },
  { href: '/developers', title: 'Developer API', sub: 'Connect your app', icon: '🔌', tint: 'bg-green-500/15' },
  { href: '/support', title: 'Support', sub: 'Chat & order updates', icon: '🎧', tint: 'bg-violet-500/15' },
];

export default function BottomNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const active = (href: string) => (href === '/dashboard' ? pathname === '/dashboard' : !!pathname?.startsWith(href));

  const Tab = ({ href, label, d }: { href: string; label: string; d: string }) => {
    const on = active(href);
    return (
      <Link href={href} className="flex-1 flex flex-col items-center gap-0.5 py-1">
        <Icon d={d} className={on ? 'text-[var(--primary)]' : 'text-gray-400 dark:text-gray-500'} />
        <span className={`text-[10px] ${on ? 'text-[var(--primary)] font-bold' : 'text-gray-500 dark:text-gray-400 font-medium'}`}>{label}</span>
      </Link>
    );
  };

  return (
    <>
      {open && (
        <div className="md:hidden fixed inset-0 z-[60] flex items-end" role="dialog" aria-modal="true" aria-label="All services">
          <button aria-label="Close" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className="relative w-full m-3 mb-[calc(0.75rem+env(safe-area-inset-bottom))] rounded-3xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5 shadow-2xl animate-[sheetUp_.22s_ease-out]">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">All Services</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">Jump straight to any BestPlugMarketplace service</p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-500 flex items-center justify-center text-lg">
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto">
              {SERVICES.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="flex items-center gap-2.5 rounded-2xl border border-gray-200 dark:border-gray-700 p-2.5 active:scale-[0.98] transition-transform"
                >
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 ${s.tint}`}>{s.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-gray-800 dark:text-gray-100 truncate">{s.title}</span>
                    <span className="block text-[11px] text-gray-500 dark:text-gray-400 truncate">{s.sub}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 flex items-end px-2 pt-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
        <Tab href="/dashboard" label="Home" d={ICONS.home} />
        <Tab href="/orders" label="Orders" d={ICONS.orders} />
        <div className="flex-1 flex justify-center">
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label="All services"
            aria-expanded={open}
            className="-mt-7 w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--primary)] to-indigo-600 text-white shadow-lg shadow-[color-mix(in_srgb,var(--primary)_40%,transparent)] flex items-center justify-center active:scale-95 transition-transform"
          >
            <svg viewBox="0 0 24 24" className={`w-7 h-7 transition-transform ${open ? 'rotate-45' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
        <Tab href="/fund" label="Wallet" d={ICONS.wallet} />
        <Tab href="/settings" label="Profile" d={ICONS.profile} />
      </nav>
    </>
  );
}
