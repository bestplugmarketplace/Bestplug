'use client';
import { useState, useEffect, useCallback } from 'react';

export type ViewMode = 'grid' | 'list';

// Persists per storageKey so different listing pages (accounts, catalog,
// etc.) can each remember their own grid/list preference independently,
// same idea as CollapsibleSection's per-section storage.
export function useViewMode(storageKey: string, defaultMode: ViewMode = 'grid') {
  const fullKey = `viewMode:${storageKey}`;
  const [mode, setModeState] = useState<ViewMode>(defaultMode);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(fullKey);
      if (stored === 'grid' || stored === 'list') setModeState(stored);
    } catch {
      // ignore storage failures - just use defaultMode
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setMode = useCallback(
    (next: ViewMode) => {
      setModeState(next);
      try {
        localStorage.setItem(fullKey, next);
      } catch {
        // ignore storage failures
      }
    },
    [fullKey]
  );

  // Before hydration, report defaultMode (matches server render) to avoid
  // a flash/mismatch - same pattern as CollapsibleSection.
  return [hydrated ? mode : defaultMode, setMode] as const;
}
