'use client';
import Link from 'next/link';
import { formatNaira } from '@/lib/money';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Logo from '@/components/Logo';
import NotificationBell from '@/components/NotificationBell';
import ThemeToggle from '@/components/ThemeToggle';
import CurrencyToggle from '@/components/CurrencyToggle';
import Ticker from '@/components/Ticker';
import { useSidebar } from '@/lib/sidebarContext';
import { useBranding } from '@/lib/brandingContext';

// A panel owner only picks ONE color, but the site's design uses a
// darker shade for hover states and a lighter one for subtle
// backgrounds - this derives both from their single choice rather than
// asking them to pick 3 colors that have to look right together.
function darkenColor(hex: string, factor: number): string {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!match) return hex;
  const [r, g, b] = [match[1], match[2], match[3]].map((h) => Math.min(255, Math.round(parseInt(h, 16) * factor)));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpen } = useSidebar();
  const [balance, setBalance] = useState<number | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  const branding = useBranding();

  useEffect(() => {
    // The fetch itself now happens once, shared, in BrandingProvider -
    // this just reacts to the result to set the CSS color variables,
    // which is what actually makes every button/link/badge across the
    // whole site (all converted to reference var(--primary) instead of
    // a hardcoded hex) respond to the panel's own chosen color.
    if (branding?.isPanelDomain && branding.accentColor) {
      document.documentElement.style.setProperty('--primary', branding.accentColor);
      document.documentElement.style.setProperty('--primary-dark', darkenColor(branding.accentColor, 0.85));
      document.documentElement.style.setProperty('--primary-light', darkenColor(branding.accentColor, 1.15));
    }
  }, [branding]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/wallet/balance', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.balance === 'number') setBalance(data.balance);
      })
      .catch(() => {});

    fetch('/api/cart', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.items)) {
          setCartCount(data.items.reduce((sum: number, i: any) => sum + i.quantity, 0));
        }
      })
      .catch(() => {});
  }, [pathname]);

  return (
    <div className="w-full sticky top-0 z-50">
    <nav className="w-full bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 px-3 py-3 md:p-4 flex justify-between items-center shadow-sm transition-colors">
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className="md:hidden p-2 -ml-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
        >
          <span className="text-xl leading-none">☰</span>
        </button>
        {branding === null ? (
          // Still waiting on the branding check - a same-sized blank
          // spacer rather than defaulting to our own logo first, which
          // is exactly what caused a visible flash-then-swap on every
          // single page load for a panel customer.
          <div className="h-8 w-8" aria-hidden="true" />
        ) : branding.isPanelDomain ? (
          <Link href="/dashboard" className="flex items-center gap-2" aria-label={`${branding.displayName} home`}>
            {branding.logoUrl ? (
              <img src={branding.logoUrl} alt={branding.displayName} className="h-8 w-8 rounded-lg object-cover" />
            ) : (
              <div
                className="h-8 w-8 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0"
                style={{ backgroundColor: branding.accentColor || '#16a34a' }}
              >
                {(branding.displayName || '?').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="font-bold text-gray-800 dark:text-gray-100 hidden sm:inline">{branding.displayName}</span>
          </Link>
        ) : (
          <Link href="/dashboard" className="flex items-center gap-2" aria-label="BestPlugMarketplace home">
            <Logo />
          </Link>
        )}
      </div>

      <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-sm mx-4">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search accounts & SMM services..."
          aria-label="Search accounts and SMM services"
          className="w-full px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-sm text-gray-800 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-[color-mix(in_srgb,var(--primary)_50%,transparent)] transition-colors"
        />
      </form>

      <div className="flex items-center gap-2 md:gap-4">
        <div className="hidden sm:block">
          <CurrencyToggle />
        </div>
        <ThemeToggle />
        <NotificationBell />
        {balance !== null && (
          <Link
            href="/fund"
            aria-label="Wallet balance - tap to fund"
            className="flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-[var(--primary)] text-white text-xs sm:text-sm font-bold hover:bg-[var(--primary-dark)] transition-colors whitespace-nowrap"
          >
            <span className="hidden sm:inline font-semibold opacity-90">Balance:</span>
            <span>{formatNaira(balance)}</span>
            <span className="w-5 h-5 rounded-full bg-white/25 flex items-center justify-center text-sm leading-none">+</span>
          </Link>
        )}
        <Link
          href="/cart"
          className="relative hidden md:block p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          aria-label="Cart"
        >
          <span className="text-xl">🛒</span>
          {cartCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-[var(--primary)] text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {cartCount > 9 ? '9+' : cartCount}
            </span>
          )}
        </Link>
      </div>
    </nav>
    <Ticker />
    </div>
  );
}
