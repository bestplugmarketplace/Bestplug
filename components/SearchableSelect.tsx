'use client';
import { useState, useRef, useEffect, useMemo } from 'react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder: string;
  loadingText?: string;
  loading?: boolean;
  disabled?: boolean;
  emptyText?: string;
}

// A single reusable dropdown-with-search, used everywhere a customer has to
// pick one item out of a long list (country, service, pool) - replaces a
// plain <select> that forces scrolling through potentially hundreds of
// options with no way to filter. Matches the pattern real customers are
// already used to from other services in this space.
export default function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  loadingText = 'Loading...',
  loading = false,
  disabled = false,
  emptyText = 'No options available',
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    if (!search.trim()) return options;
    const q = search.trim().toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search]);

  // Close the dropdown on any click outside it - standard combobox behavior.
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (open) {
      setSearch('');
      // Focus the search box the moment it opens, so typing works instantly.
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [open]);

  const isDisabled = disabled || loading || options.length === 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => !isDisabled && setOpen((o) => !o)}
        disabled={isDisabled}
        className="w-full p-3 bg-gray-700 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-[var(--server-accent)] outline-none transition disabled:opacity-50 text-left flex items-center justify-between"
      >
        <span className={selectedOption ? 'text-white' : 'text-gray-400'}>
          {loading ? loadingText : selectedOption ? selectedOption.label : options.length === 0 ? emptyText : placeholder}
        </span>
        <span className="text-gray-400 ml-2">▾</span>
      </button>

      {open && !isDisabled && (
        <div className="absolute z-30 mt-1 w-full bg-gray-800 border border-gray-600 rounded-lg shadow-xl overflow-hidden">
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="w-full p-3 bg-gray-900 border-b border-gray-600 text-white outline-none"
          />
          <div className="max-h-64 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="p-3 text-sm text-gray-500">No matches.</p>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 text-sm transition-colors ${
                    opt.disabled
                      ? 'text-gray-600 cursor-not-allowed'
                      : opt.value === value
                        ? 'bg-[var(--server-accent)]/20 text-white font-semibold'
                        : 'text-gray-200 hover:bg-gray-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
