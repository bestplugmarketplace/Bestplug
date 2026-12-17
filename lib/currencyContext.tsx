'use client';
import { createContext, useContext, useState, useEffect } from 'react';

type Currency = 'NGN' | 'USD';

interface CurrencyContextValue {
  currency: Currency;
  toggle: () => void;
  // Formats an amount that's already in NGN. When the display currency is
  // USD, this converts to an ESTIMATE for browsing convenience only - it
  // never changes what's actually charged, which always happens in NGN.
  format: (ngnAmount: number) => string;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrency] = useState<Currency>('NGN');
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('displayCurrency');
    if (stored === 'USD' || stored === 'NGN') setCurrency(stored);

    fetch('/api/exchange-rate')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && typeof data.rate === 'number') setRate(data.rate);
      })
      .catch(() => {});
  }, []);

  const toggle = () => {
    setCurrency((prev) => {
      const next = prev === 'NGN' ? 'USD' : 'NGN';
      localStorage.setItem('displayCurrency', next);
      return next;
    });
  };

  const format = (ngnAmount: number): string => {
    if (currency === 'NGN' || !rate) {
      return `₦${ngnAmount.toLocaleString()}`;
    }
    const usd = ngnAmount / rate;
    return `≈ $${usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return <CurrencyContext.Provider value={{ currency, toggle, format }}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    // Harmless fallback if ever rendered outside the provider - just
    // shows plain NGN.
    return {
      currency: 'NGN' as Currency,
      toggle: () => {},
      format: (n: number) => `₦${n.toLocaleString()}`,
    };
  }
  return ctx;
}
