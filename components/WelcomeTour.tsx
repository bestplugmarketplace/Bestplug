'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useBrandName } from '@/lib/useBrandName';

const STORAGE_KEY = 'bestplug_welcome_tour_seen';

interface Slide {
  icon: string;
  title: string;
  text: string;
  href?: string;
  linkLabel?: string;
}

const SLIDES: Slide[] = [
  {
    icon: '👋',
    title: 'Welcome to BestPlugMarketplace!',
    text: "Let's take 30 seconds to show you around - tap Next whenever you're ready.",
  },
  {
    icon: '💰',
    title: 'Everything starts with your wallet',
    text: 'Add money once, then buy anything on the site from that balance - no re-entering card details every time.',
    href: '/fund',
    linkLabel: 'Fund my wallet',
  },
  {
    icon: '📱',
    title: 'Buy what you need',
    text: 'Virtual numbers for SMS codes, social media boosts, ready-made accounts, or items from other sellers - all in one place.',
    href: '/how-it-works',
    linkLabel: 'See everything you can buy',
  },
  {
    icon: '🔍',
    title: 'Can\'t find something?',
    text: 'Use the search bar at the top of any page - it looks across everything the site sells at once.',
  },
  {
    icon: '🆘',
    title: "Stuck? We're right here.",
    text: 'Tap the green chat bubble in the corner any time - a real person will help you out.',
    href: '/how-it-works',
    linkLabel: 'See the full guide anytime',
  },
];

export default function WelcomeTour() {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const brandName = useBrandName();

  useEffect(() => {
    const token = localStorage.getItem('token');
    const seen = localStorage.getItem(STORAGE_KEY);
    if (token && !seen) setVisible(true);
  }, []);

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    setVisible(false);
  };

  if (!visible) return null;

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[100]">
      <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
        <div className="flex justify-end mb-2">
          <button onClick={dismiss} className="text-xs text-gray-400 hover:text-gray-600">
            Skip
          </button>
        </div>

        <div className="text-center mb-6">
          <p className="text-5xl mb-3">{slide.icon}</p>
          <h2 className="text-lg font-bold text-gray-800 mb-2">{slide.title.replace('BestPlugMarketplace', brandName)}</h2>
          <p className="text-sm text-gray-600">{slide.text}</p>
          {slide.href && (
            <Link href={slide.href} onClick={dismiss} className="inline-block mt-3 text-sm font-semibold text-[var(--primary)] hover:underline">
              {slide.linkLabel} →
            </Link>
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5 mb-4">
          {SLIDES.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-[var(--primary)]' : 'w-1.5 bg-gray-200'}`}
            />
          ))}
        </div>

        <div className="flex gap-2">
          {step > 0 && (
            <button onClick={() => setStep((s) => s - 1)} className="flex-1 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-semibold">
              Back
            </button>
          )}
          <button
            onClick={() => (isLast ? dismiss() : setStep((s) => s + 1))}
            className="flex-1 btn-primary text-sm py-2"
          >
            {isLast ? "Let's Go!" : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
