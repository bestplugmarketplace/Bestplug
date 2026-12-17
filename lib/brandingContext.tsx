'use client';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';

interface PanelBranding {
  isPanelDomain: boolean;
  displayName?: string;
  logoUrl?: string | null;
  accentColor?: string;
  contactLink?: string | null;
}

const BrandingContext = createContext<PanelBranding | null>(null);

// Navbar and Footer (and BrandedLogo, used across 5 auth pages) each
// used to independently fetch /api/panel/branding on every single page
// load - meaning 2-3 separate network round trips for the exact same
// answer to "whose branding should show right now?" on every
// navigation. This fetches it ONCE per page load and shares the result,
// which is exactly the kind of redundant-request overhead that adds up
// into the "the panel loads slowly" complaint - each of those requests
// is small, but they're not free, and doing 2-3x more of them than
// necessary on every single page was never worth it.
export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<PanelBranding | null>(null);

  useEffect(() => {
    fetch('/api/panel/branding')
      .then((res) => res.json())
      .then((data) => setBranding(data))
      .catch(() => setBranding({ isPanelDomain: false }));
  }, []);

  return <BrandingContext.Provider value={branding}>{children}</BrandingContext.Provider>;
}

// Returns null while still loading, matching the existing "blank
// placeholder until known" pattern already used in Navbar/Footer to
// avoid a flash of the wrong logo.
export function useBranding(): PanelBranding | null {
  return useContext(BrandingContext);
}
