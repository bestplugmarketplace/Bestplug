'use client';

import { useEffect, useState } from 'react';

interface Cool { key: string; label: string; minutesLeft: number }

// Slim site-wide notice while a service is paused because a provider ran
// out of balance. Checks every minute; hidden when nothing is paused.
export default function CooldownBanner() {
  const [list, setList] = useState<Cool[]>([]);

  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch('/api/status/cooldowns')
        .then((r) => r.json())
        .then((d) => !stop && setList(d.cooldowns || []))
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  if (!list.length) return null;
  const mins = Math.max(...list.map((c) => c.minutesLeft));
  const names = list.map((c) => c.label).join(', ');
  return (
    <div className="bg-sky-50 dark:bg-sky-950 border-b border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-100 text-xs sm:text-sm px-4 py-2 text-center">
      🧊 <b>{names}</b> {list.length === 1 ? 'is' : 'are'} on a quick cool down - back in about {mins} min. Everything else is working normally.
    </div>
  );
}
