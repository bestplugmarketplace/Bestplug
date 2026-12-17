'use client';
import type { ViewMode } from '@/lib/useViewMode';

export default function ViewToggle({ mode, onChange }: { mode: ViewMode; onChange: (m: ViewMode) => void }) {
  return (
    <div className="inline-flex items-center border border-gray-300 rounded-lg overflow-hidden shrink-0">
      <button
        onClick={() => onChange('grid')}
        aria-label="Grid view"
        aria-pressed={mode === 'grid'}
        className={`px-3 py-2 text-sm transition-colors ${
          mode === 'grid' ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-500 hover:text-gray-800'
        }`}
      >
        ▦
      </button>
      <button
        onClick={() => onChange('list')}
        aria-label="List view"
        aria-pressed={mode === 'list'}
        className={`px-3 py-2 text-sm transition-colors border-l border-gray-300 ${
          mode === 'list' ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-500 hover:text-gray-800'
        }`}
      >
        ☰
      </button>
    </div>
  );
}
