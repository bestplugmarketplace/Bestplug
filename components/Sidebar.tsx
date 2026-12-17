'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import CurrencyToggle from '@/components/CurrencyToggle';
import { useSidebar } from '@/lib/sidebarContext';

// Grouped like the reference app: Main / Shop / Community / Activity /
// Account / Help. Every existing destination is kept - this only
// reorganises them so shopping and community features are one tap away.
const TOP_LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: '📊' },
  { href: '/how-it-works', label: 'How It Works', icon: '👋' },
];

const SECTIONS: { title: string; links: { href: string; label: string; icon: string }[] }[] = [
  {
    title: 'SHOP',
    links: [
      { href: '/accounts', label: 'Buy Accounts & Logs', icon: '🗃️' },
      { href: '/numbers', label: 'Virtual Numbers', icon: '📞' },
      { href: '/smm', label: 'Social Boosting', icon: '🚀' },
      { href: '/catalog', label: 'My Catalog', icon: '🛍️' },
      { href: '/premium', label: 'Premium & Coins', icon: '💎' },
    ],
  },
  {
    title: 'COMMUNITY',
    links: [
      { href: '/hall-of-champions', label: 'Leaderboard', icon: '🏆' },
      { href: '/badges', label: 'Achievements', icon: '🏅' },
      { href: '/referrals', label: 'Referrals', icon: '🎁' },
    ],
  },
  {
    title: 'ACTIVITY',
    links: [
      { href: '/orders', label: 'My Orders', icon: '📦' },
      { href: '/history', label: 'Transaction History', icon: '📜' },
      { href: '/cart', label: 'Cart', icon: '🛒' },
      { href: '/wishlist', label: 'Wishlist', icon: '❤️' },
      { href: '/recently-viewed', label: 'Recently Viewed', icon: '🕒' },
    ],
  },
  {
    title: 'ACCOUNT',
    links: [
      { href: '/fund', label: 'Fund Wallet', icon: '💰' },
      { href: '/panel', label: 'Child Panel', icon: '🖥️' },
      { href: '/settings', label: 'Account Settings', icon: '⚙️' },
    ],
  },
  {
    title: 'HELP & SUPPORT',
    links: [
      { href: '/support', label: 'Support', icon: '🎧' },
      { href: '/how-to-login', label: 'How to Login', icon: '📖' },
      { href: '/tools/2fa', label: '2FA Code Tool', icon: '🔐' },
      { href: '/tools/x-checker', label: 'X Account Checker', icon: '🔎' },
      { href: '/tools/list-cleaner', label: 'Account List Cleaner', icon: '🧹' },
      { href: '/tools/whatsapp-link', label: 'WhatsApp Link Maker', icon: '💬' },
      { href: '/tools/smm-calculator', label: 'SMM Cost Calculator', icon: '🧮' },
      { href: '/faq', label: 'FAQ', icon: '❓' },
      { href: '/developers', label: 'Developer API', icon: '🧩' },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { open, setOpen } = useSidebar();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    fetch('/api/account/is-admin', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => res.json())
      .then((data) => setIsAdmin(!!data.isAdmin))
      .catch(() => {});
  }, []);

  const sections = isAdmin
    ? SECTIONS.map((s) =>
        s.title === 'ACCOUNT' ? { ...s, links: [...s.links, { href: '/admin', label: 'Admin Panel', icon: '⚙️' }] } : s
      )
    : SECTIONS;

  // Prevent background scroll while the mobile drawer is open.
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const NavLink = ({ link }: { link: { href: string; label: string; icon: string } }) => {
    const active = pathname === link.href;
    return (
      <Link
        href={link.href}
        className={`flex items-center gap-3 text-sm font-medium transition-colors px-3 py-2 rounded-lg ${
          active
            ? 'bg-green-50 dark:bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] text-[var(--primary)] font-semibold'
            : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-[var(--primary)]'
        }`}
      >
        <span className="text-lg">{link.icon}</span>
        <span>{link.label}</span>
      </Link>
    );
  };

  const NavLinks = () => (
    <nav className="flex flex-col">
      <div className="flex flex-col space-y-1 mb-3">
        {TOP_LINKS.map((link) => (
          <NavLink key={link.href} link={link} />
        ))}
      </div>
      {sections.map((section) => (
        <div key={section.title} className="mb-3">
          <p className="px-3 py-1.5 text-xs font-bold text-gray-400 dark:text-gray-500 tracking-wide bg-gray-50 dark:bg-gray-900/40 rounded-md mb-1">
            {section.title}
          </p>
          <div className="flex flex-col space-y-1">
            {section.links.map((link) => (
              <NavLink key={link.href} link={link} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Mobile drawer + overlay - only rendered while open */}
      {open && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[82%] bg-white dark:bg-gray-900 h-full p-4 overflow-y-auto shadow-xl flex flex-col animate-slide-in-left">
            <div className="flex items-center justify-between mb-4">
              <span className="font-semibold text-gray-500 dark:text-gray-400 text-sm">MENU</span>
              <div className="sm:hidden"><CurrencyToggle /></div>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400 font-bold"
              >
                ✕
              </button>
            </div>
            <div className="flex-1">
              <NavLinks />
            </div>
            <button
              onClick={() => {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                setOpen(false);
                router.push('/login');
              }}
              className="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-[var(--primary)] transition-colors"
            >
              <span>↪</span> Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Desktop sidebar - unchanged behavior */}
      <aside className="hidden md:block md:w-64 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700 p-6 md:min-h-screen transition-colors">
        <NavLinks />
      </aside>
    </>
  );
}
