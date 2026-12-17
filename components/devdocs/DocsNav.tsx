'use client';

import { useEffect, useState } from 'react';

interface NavItem { id: string; title: string }

// Desktop: sticky side menu that highlights the section in view.
// Phone: a horizontal, scrollable chip bar stuck to the top.
export default function DocsNav({ items, variant }: { items: NavItem[]; variant: 'mobile' | 'desktop' }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: '-80px 0px -60% 0px' },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [items]);

  const link = (i: NavItem, mobile: boolean) => (
    <a
      key={i.id}
      href={`#${i.id}`}
      className={
        mobile
          ? `text-xs font-semibold px-3 py-1.5 rounded-full whitespace-nowrap border ${
              active === i.id
                ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                : 'bg-white text-gray-600 border-gray-200'
            }`
          : `block text-sm px-3 py-1.5 rounded-lg ${
              active === i.id ? 'bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-[var(--primary)] font-semibold' : 'text-gray-600 hover:text-gray-900'
            }`
      }
    >
      {i.title}
    </a>
  );

  if (variant === 'mobile') {
    return (
      <nav className="lg:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-[var(--background)] border-b border-gray-200 flex gap-2 overflow-x-auto no-scrollbar">
        {items.map((i) => link(i, true))}
      </nav>
    );
  }
  return <nav className="hidden lg:block sticky top-6 space-y-0.5">{items.map((i) => link(i, false))}</nav>;
}
