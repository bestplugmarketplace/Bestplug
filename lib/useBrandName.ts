'use client';
import { useEffect, useState } from 'react';

// A handful of pages (Welcome Tour, Marketplace, How It Works, Numbers,
// Hall of Champions, Sell) had "BestPlugMarketplace" written directly into their
// copy - unlike the Navbar/Footer/logo, which are dynamic components,
// these are just plain text baked into each page, so a panel customer
// saw your name mentioned throughout their own site's content no
// matter how well the logo/colors were branded. This hook returns
// whichever name is correct for the current visitor, defaulting to
// 'BestPlugMarketplace' both while the check is still loading and for anyone
// who genuinely isn't on a panel domain - so it's always safe to use
// immediately without a loading/null state to handle at each call site.
export function useBrandName(): string {
  const [name, setName] = useState('BestPlugMarketplace');

  useEffect(() => {
    fetch('/api/panel/branding')
      .then((res) => res.json())
      .then((data) => {
        if (data.isPanelDomain && data.displayName) setName(data.displayName);
      })
      .catch(() => {});
  }, []);

  return name;
}
