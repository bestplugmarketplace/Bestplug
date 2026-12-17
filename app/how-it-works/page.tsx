'use client';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { useBrandName } from '@/lib/useBrandName';

interface Step {
  icon: string;
  title: string;
  text: string;
  href: string;
  linkLabel: string;
}

interface Section {
  emoji: string;
  title: string;
  intro: string;
  steps: Step[];
}

const SECTIONS: Section[] = [
  {
    emoji: '💰',
    title: 'Step 1: Fund Your Wallet',
    intro: 'Everything on BestPlugMarketplace is paid for from your own wallet balance - no card details needed every time.',
    steps: [
      {
        icon: '➕',
        title: 'Add money to your wallet',
        text: 'Tap "Fund Wallet" anywhere on the site, choose how much, and pay with your bank card or transfer. It shows up in your wallet right away.',
        href: '/fund',
        linkLabel: 'Fund my wallet',
      },
    ],
  },
  {
    emoji: '📱',
    title: 'Step 2: Buy What You Need',
    intro: "BestPlugMarketplace has a few different things you can buy - here's what each one is, in plain terms.",
    steps: [
      {
        icon: '📲',
        title: 'Virtual Numbers',
        text: 'A temporary phone number to receive an SMS verification code for things like WhatsApp, Telegram, or any app that texts you a code to sign up.',
        href: '/numbers',
        linkLabel: 'Get a number',
      },
      {
        icon: '🚀',
        title: 'SMM Services',
        text: 'Boost a social media page or post - followers, likes, views, and similar. Pick a service, paste your link, choose how many, and pay.',
        href: '/smm',
        linkLabel: 'Boost an account',
      },
      {
        icon: '🗂️',
        title: 'Buy Accounts',
        text: 'Ready-made accounts (like aged Gmail accounts) or other digital items - delivered to you instantly after payment.',
        href: '/accounts',
        linkLabel: 'Browse accounts',
      },
    ],
  },
  {
    emoji: '📦',
    title: 'Step 3: Find What You Bought',
    intro: 'Everything you buy is saved so you never lose it.',
    steps: [
      {
        icon: '🧾',
        title: 'Check your Orders',
        text: 'Every account, code, or item you bought is listed here - tap "View Logs" on any order to see the details again.',
        href: '/orders',
        linkLabel: 'See my orders',
      },
      {
        icon: '📜',
        title: 'Check your Transaction History',
        text: 'A record of every time money moved in or out of your wallet - deposits, purchases, refunds, and bonuses.',
        href: '/history',
        linkLabel: 'See wallet history',
      },
    ],
  },
  {
    emoji: '🆘',
    title: 'Something Wrong or Confused?',
    intro: "That's completely okay - here's how to get real help.",
    steps: [
      {
        icon: '💬',
        title: 'Talk to Support',
        text: 'Tap the green chat bubble in the bottom corner of any page, any time - a real person (or our assistant) will help you sort it out.',
        href: '/support',
        linkLabel: 'Get help now',
      },
    ],
  },
];

export default function HowItWorksPage() {
  const brandName = useBrandName();
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 max-w-3xl mx-auto w-full">
          <div className="text-center mb-8">
            <p className="text-5xl mb-3">👋</p>
            <h1 className="text-2xl md:text-4xl font-bold text-gray-800 mb-2">How {brandName} Works</h1>
            <p className="text-gray-500">A simple walkthrough - no confusing terms, just what to tap and why.</p>
          </div>

          <div className="space-y-8">
            {SECTIONS.map((section) => (
              <div key={section.title}>
                <h2 className="text-lg font-bold text-gray-800 mb-1">
                  {section.emoji} {section.title}
                </h2>
                <p className="text-sm text-gray-500 mb-4">{section.intro.replace('BestPlugMarketplace', brandName)}</p>
                <div className="grid md:grid-cols-2 gap-3">
                  {section.steps.map((step) => (
                    <div key={step.title} className="card p-4">
                      <div className="flex items-start gap-3">
                        <span className="text-3xl shrink-0">{step.icon}</span>
                        <div>
                          <p className="font-bold text-gray-800 mb-1">{step.title}</p>
                          <p className="text-sm text-gray-600 mb-3">{step.text}</p>
                          <Link href={step.href} className="text-sm font-semibold text-[var(--primary)] hover:underline">
                            {step.linkLabel} →
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 text-center card p-6 bg-green-50 border border-green-200">
            <p className="text-gray-700 font-semibold mb-1">Still not sure about something?</p>
            <p className="text-sm text-gray-500 mb-3">There's no silly question - just ask us directly.</p>
            <Link href="/support" className="btn-primary inline-block px-6 py-2">
              💬 Chat with Support
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
