'use client';
import { useState, useEffect } from 'react';

interface CollapsibleSectionProps {
  title: string;
  storageKey: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  badge?: React.ReactNode;
}

// Wraps a dashboard section with a clickable header that shows/hides its
// content. The open/closed state is remembered per section (per browser)
// so a section someone collapses stays collapsed on their next visit,
// instead of resetting every reload.
export default function CollapsibleSection({
  title,
  storageKey,
  defaultOpen = true,
  children,
  badge,
}: CollapsibleSectionProps) {
  const fullKey = `dashboardSection:${storageKey}`;
  const [open, setOpen] = useState(defaultOpen);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(fullKey);
      if (stored !== null) setOpen(stored === 'open');
    } catch {
      // ignore storage failures - just use defaultOpen
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(fullKey, next ? 'open' : 'closed');
    } catch {
      // ignore storage failures
    }
  };

  return (
    <div className="mb-8">
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between gap-3 mb-4 group"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2">
          <h2 className="text-xl font-bold text-gray-800">{title}</h2>
          {badge}
        </span>
        <span
          className={`text-gray-400 group-hover:text-[var(--primary)] transition-transform ${open ? 'rotate-180' : ''}`}
        >
          ▾
        </span>
      </button>
      {/* Render children once hydrated matches stored state to avoid a
          server/client mismatch flash - before hydration, fall back to
          defaultOpen (same value the server rendered) so there's no
          visible flicker on first paint. */}
      {(hydrated ? open : defaultOpen) && <div>{children}</div>}
    </div>
  );
}
