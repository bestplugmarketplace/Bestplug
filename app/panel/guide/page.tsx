'use client';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

interface Item {
  icon: string;
  title: string;
  text: string;
  href?: string;
  linkLabel?: string;
}

interface Section {
  emoji: string;
  title: string;
  items: Item[];
}

const SECTIONS: Section[] = [
  {
    emoji: '💰',
    title: 'How the money actually works',
    items: [
      {
        icon: '✅',
        title: "You don't need to fund anything",
        text: 'Your customers pay for their own purchases from their own wallet - exactly like any normal customer. You never need to pre-load money into your panel for their orders to go through.',
      },
      {
        icon: '📈',
        title: 'Your markup is pure profit, credited automatically',
        text: "Every time a tagged customer buys something, the difference between your price and our price lands in your Panel Wallet automatically - no action needed from you.",
      },
      {
        icon: '🏦',
        title: 'Withdraw whenever you want',
        text: 'Move your Panel Wallet balance to your own bank account any time - there\'s no minimum balance you need to maintain, and no schedule you need to follow.',
        href: '/panel',
        linkLabel: 'Go withdraw',
      },
    ],
  },
  {
    emoji: '🌐',
    title: 'Your domain - what to keep an eye on',
    items: [
      {
        icon: '⚠️',
        title: 'Renewing your domain is on YOU, not us',
        text: 'The fee you paid us was to connect your domain to your panel - it does not cover renewing the domain itself with whoever you bought it from (Namecheap, GoDaddy, etc). If that renewal lapses, your whole panel goes offline until you renew it, even though nothing changed on our end.',
      },
      {
        icon: '🔍',
        title: 'Check it loads correctly every so often',
        text: "Visit your own domain occasionally, especially after any change to your DNS settings elsewhere - if it stops showing your branded panel, reach out to support right away rather than waiting for a customer to tell you.",
      },
    ],
  },
  {
    emoji: '🎛️',
    title: 'Settings worth revisiting periodically',
    items: [
      {
        icon: '💵',
        title: "Review your markup percentages",
        text: "Markups aren't one-and-done - it's worth checking them occasionally against what similar panels or providers charge, so you're neither leaving money on the table nor pricing yourself out.",
        href: '/panel',
        linkLabel: 'Review markups',
      },
      {
        icon: '🎨',
        title: 'Keep your branding current',
        text: 'Your logo, display name, and accent color all show up across your entire panel - the moment you update any of them in settings, it applies everywhere automatically.',
      },
      {
        icon: '💬',
        title: 'Keep your contact link working',
        text: "If you add your own WhatsApp, Telegram, or email as a contact link, make sure it's actually one you check - it shows up on your panel for customers to reach you directly.",
      },
    ],
  },
  {
    emoji: '🆘',
    title: 'When something goes wrong',
    items: [
      {
        icon: '🔧',
        title: 'Platform issues are still on us',
        text: 'The numbers, SMM, and accounts your customers buy are still fulfilled by our infrastructure behind the scenes - if a customer has an issue with the actual product (not your branding or pricing), that\'s something only we can fix.',
        href: '/support',
        linkLabel: 'Reach our support',
      },
      {
        icon: '📧',
        title: 'One honest limitation worth knowing',
        text: "Order confirmation emails and similar notifications still come from us, not your own branding - the website itself is fully yours, but automated emails are a separate system we haven't extended per-panel.",
      },
    ],
  },
];

export default function PanelGuidePage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 max-w-3xl mx-auto w-full">
          <div className="mb-8">
            <Link href="/panel" className="text-sm text-[#16a34a] font-semibold hover:underline">
              ← Back to your panel
            </Link>
            <h1 className="text-2xl md:text-4xl font-bold text-gray-800 mt-2 mb-2">Running Your Panel</h1>
            <p className="text-gray-500">
              A short, honest guide to what's automatic, what's on you, and what to check periodically.
            </p>
          </div>

          <div className="space-y-8">
            {SECTIONS.map((section) => (
              <div key={section.title}>
                <h2 className="text-lg font-bold text-gray-800 mb-4">
                  {section.emoji} {section.title}
                </h2>
                <div className="space-y-3">
                  {section.items.map((item) => (
                    <div key={item.title} className="card p-4">
                      <div className="flex items-start gap-3">
                        <span className="text-2xl shrink-0">{item.icon}</span>
                        <div>
                          <p className="font-bold text-gray-800 mb-1">{item.title}</p>
                          <p className="text-sm text-gray-600 mb-2">{item.text}</p>
                          {item.href && (
                            <Link href={item.href} className="text-sm font-semibold text-[#16a34a] hover:underline">
                              {item.linkLabel} →
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
