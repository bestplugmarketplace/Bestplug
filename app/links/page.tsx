import type { Metadata } from 'next';
import Image from 'next/image';
import { TELEGRAM_URL, WHATSAPP_CHANNEL_URL, WHATSAPP_COMMUNITY_URL } from '@/lib/contactLinks';

// One short link (yourdomain.com/links) for bios and status posts:
// the store plus every channel.

export const metadata: Metadata = {
  title: 'BestPlugMarketplace - All links',
  description: 'Shop, Telegram, WhatsApp channel and community - all in one place.',
  openGraph: {
    title: 'BestPlugMarketplace - All links',
    description: 'Shop, Telegram, WhatsApp channel and community - all in one place.',
    images: ['/logo-full.png'],
  },
};

const LINKS = [
  { href: '/', label: 'Visit BestPlugMarketplace', sub: 'Numbers, boosting, accounts & premium', icon: '🛒', primary: true },
  { href: TELEGRAM_URL, label: 'Telegram', sub: 'Updates & support', icon: '✈️', color: '#229ED9' },
  { href: WHATSAPP_CHANNEL_URL, label: 'WhatsApp Channel', sub: 'Deals & announcements', icon: '📢', color: '#25D366' },
  { href: WHATSAPP_COMMUNITY_URL, label: 'WhatsApp Community', sub: 'Chat with other customers', icon: '👥', color: '#128C7E' },
].filter((l) => l.href);

export default function LinksPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[color-mix(in_srgb,var(--primary)_18%,transparent)] to-transparent flex justify-center px-4 py-10">
      <div className="w-full max-w-sm text-center">
        <Image src="/logo-mark.png" alt="BestPlugMarketplace" width={88} height={88} className="mx-auto rounded-2xl shadow-lg" priority />
        <h1 className="text-2xl font-extrabold text-gray-800 mt-4">BestPlugMarketplace</h1>
        <p className="text-sm text-gray-500 mt-1 mb-8">One wallet. Every digital service.</p>

        <div className="space-y-3">
          {LINKS.map((l) => {
            const external = l.href.startsWith('http');
            return (
              <a
                key={l.label}
                href={l.href}
                {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left shadow-sm transition-transform active:scale-[0.98] ${
                  l.primary ? 'bg-[var(--primary)] text-white' : 'bg-white border border-gray-200 text-gray-800'
                }`}
              >
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                  style={{ background: l.primary ? 'rgba(255,255,255,0.2)' : `${l.color}1a` }}
                >
                  {l.icon}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold">{l.label}</span>
                  <span className={`block text-xs ${l.primary ? 'text-white/80' : 'text-gray-500'}`}>{l.sub}</span>
                </span>
                <span className={l.primary ? 'text-white/80' : 'text-gray-400'}>›</span>
              </a>
            );
          })}
        </div>

        <p className="text-[11px] text-gray-400 mt-10">© {new Date().getFullYear()} BestPlugMarketplace</p>
      </div>
    </div>
  );
}
