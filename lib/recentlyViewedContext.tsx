'use client';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface RecentlyViewedItem {
  productId: string;
  type: 'account' | 'catalog' | 'smm';
  name: string;
  category?: string;
  price?: number;
  viewedAt: string;
}

interface RecentlyViewedContextValue {
  items: RecentlyViewedItem[];
  addView: (item: Omit<RecentlyViewedItem, 'viewedAt'>) => void;
  clear: () => void;
}

const RecentlyViewedContext = createContext<RecentlyViewedContextValue | null>(null);

const STORAGE_KEY = 'recentlyViewed';
const MAX_ITEMS = 12;

function readStored(): RecentlyViewedItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Unlike wishlist, this is intentionally NOT tied to a login - it should
// work for anyone browsing, and lives entirely in the browser (no server
// round trip, no account required). Newest view always goes first; an
// item viewed again just moves back to the front rather than duplicating.
export function RecentlyViewedProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<RecentlyViewedItem[]>([]);

  useEffect(() => {
    setItems(readStored());
  }, []);

  const persist = useCallback((next: RecentlyViewedItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full/unavailable (e.g. private browsing) - fail silently,
      // this is a nice-to-have feature, not critical functionality.
    }
  }, []);

  const addView = useCallback(
    (item: Omit<RecentlyViewedItem, 'viewedAt'>) => {
      setItems((prev) => {
        const withoutThisItem = prev.filter((i) => !(i.productId === item.productId && i.type === item.type));
        const next = [{ ...item, viewedAt: new Date().toISOString() }, ...withoutThisItem].slice(0, MAX_ITEMS);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage failures
        }
        return next;
      });
    },
    []
  );

  const clear = useCallback(() => {
    persist([]);
  }, [persist]);

  return (
    <RecentlyViewedContext.Provider value={{ items, addView, clear }}>
      {children}
    </RecentlyViewedContext.Provider>
  );
}

export function useRecentlyViewed() {
  const ctx = useContext(RecentlyViewedContext);
  if (!ctx) {
    // Harmless no-op fallback if ever rendered outside the provider.
    return { items: [], addView: () => {}, clear: () => {} };
  }
  return ctx;
}
