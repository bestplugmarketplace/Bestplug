'use client';
import type { BenotpPool } from '@/lib/benotp';
import { BENOTP_POOL_COLORS } from '@/lib/serverColors';

interface Props {
  selected: BenotpPool;
  onSelect: (pool: BenotpPool) => void;
  /** Only show this family's servers. */
  group?: 'usa' | 'all';
}

// Server tiles for the chosen family (USA Only or All Countries).
export default function BenotpServerGrid({ selected, onSelect, group }: Props) {
  const tiles: { pool: BenotpPool; icon: string; label: string; sub: string }[] = [
    { pool: 'usa1', icon: '🇺🇸', label: 'USA Server 1', sub: 'Best for WhatsApp & Google' },
    { pool: 'usa2', icon: '🇺🇸', label: 'USA Server 2', sub: 'Backup US route' },
    { pool: 'all1', icon: '🌍', label: 'Global Server 1', sub: 'Most countries' },
    { pool: 'all2', icon: '🌍', label: 'Global Server 2', sub: 'Backup global route' },
  ].filter((t) => !group || (group === 'usa' ? t.pool.startsWith('usa') : t.pool.startsWith('all'))) as any;

  return (
    <div className="grid grid-cols-2 gap-3">
      {tiles.map((t) => {
        const active = selected === t.pool;
        const color = BENOTP_POOL_COLORS[t.pool];
        return (
          <button
            key={t.pool}
            onClick={() => onSelect(t.pool)}
            style={active ? { borderColor: color, boxShadow: `0 0 0 1px ${color}` } : undefined}
            className={`text-left rounded-2xl p-3.5 border-2 transition-all ${active ? 'bg-white/5' : 'border-gray-600 hover:border-gray-400'}`}
          >
            <span className="text-xl">{t.icon}</span>
            <p className="text-sm font-bold text-gray-100 mt-1">{t.label}</p>
            <p className="text-[11px] text-gray-400">{t.sub}</p>
            {active && <p className="text-[10px] font-bold mt-1" style={{ color }}>● SELECTED</p>}
          </button>
        );
      })}
    </div>
  );
}
