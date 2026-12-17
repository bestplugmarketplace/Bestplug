'use client';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';

interface WishlistItem {
  productId: string;
  type: 'account' | 'catalog' | 'smm';
  name: string;
  category?: string;
  price?: number;
  addedAt: string;
}

interface WishlistContextValue {
  items: WishlistItem[];
  loading: boolean;
  isFavorited: (productId: string, type: string) => boolean;
  toggle: (item: { productId: string; type: 'account' | 'catalog' | 'smm'; name: string; category?: string; price?: number }) => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

function authHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) {
      setLoading(false);
      return;
    }
    fetch('/api/wishlist', { headers: authHeaders() })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.items)) setItems(data.items);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const isFavorited = useCallback(
    (productId: string, type: string) => items.some((i) => i.productId === productId && i.type === type),
    [items]
  );

  const toggle = useCallback(
    async (item: { productId: string; type: 'account' | 'catalog' | 'smm'; name: string; category?: string; price?: number }) => {
      const currentlyFavorited = items.some((i) => i.productId === item.productId && i.type === item.type);

      // Optimistic update - the heart flips instantly rather than waiting
      // on a round trip, then reconciles with whatever the server actually
      // has once the request resolves.
      if (currentlyFavorited) {
        setItems((prev) => prev.filter((i) => !(i.productId === item.productId && i.type === item.type)));
      } else {
        setItems((prev) => [...prev, { ...item, addedAt: new Date().toISOString() }]);
      }

      try {
        const res = await fetch('/api/wishlist', {
          method: currentlyFavorited ? 'DELETE' : 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify(item),
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.items)) {
          setItems(data.items);
        }
      } catch {
        // Network failure - revert the optimistic change so the UI
        // doesn't lie about what's actually saved server-side.
        if (currentlyFavorited) {
          setItems((prev) => [...prev, { ...item, addedAt: new Date().toISOString() }]);
        } else {
          setItems((prev) => prev.filter((i) => !(i.productId === item.productId && i.type === item.type)));
        }
      }
    },
    [items]
  );

  return (
    <WishlistContext.Provider value={{ items, loading, isFavorited, toggle }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    // Falls back to a harmless no-op if ever rendered outside the
    // provider, so nothing crashes - hearts just won't persist.
    return {
      items: [],
      loading: false,
      isFavorited: () => false,
      toggle: async () => {},
    };
  }
  return ctx;
}
