'use client';
import Logo from '@/components/Logo';
import { useBranding } from '@/lib/brandingContext';

// Auth-flow pages (login, register, password reset, email verification)
// render their own standalone branded header instead of the full
// Navbar - each one had its own hardcoded <Logo /> import, which meant
// a panel customer creating an account or logging in saw YOUR logo even
// though the rest of the page (and the domain in their address bar)
// was branded as the panel they were actually using. Shares the same
// fetch as Navbar/Footer (done once in BrandingProvider, in the root
// layout that already wraps these pages too) instead of adding a
// fourth independent fetch of the same thing.
export default function BrandedLogo({ size = 64 }: { size?: number }) {
  const branding = useBranding();

  if (branding === null) {
    return <div style={{ width: size, height: size }} aria-hidden="true" />;
  }

  if (branding.isPanelDomain) {
    return (
      <div className="flex flex-col items-center gap-2">
        {branding.logoUrl ? (
          <img
            src={branding.logoUrl}
            alt={branding.displayName}
            style={{ width: size, height: size }}
            className="rounded-xl object-cover"
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="rounded-xl bg-[var(--primary)] flex items-center justify-center text-white font-bold text-2xl"
          >
            {(branding.displayName || '?').charAt(0).toUpperCase()}
          </div>
        )}
        <span className="font-bold text-gray-800 dark:text-gray-100">{branding.displayName}</span>
      </div>
    );
  }

  return <Logo variant="stacked" />;
}
