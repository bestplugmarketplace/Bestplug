'use client';
import { useCurrency } from '@/lib/currencyContext';

export default function CurrencyToggle({ className = '' }: { className?: string }) {
  const { currency, toggle } = useCurrency();

  return (
    <button
      onClick={toggle}
      aria-label={`Switch to ${currency === 'NGN' ? 'USD' : 'NGN'} display`}
      className={`px-2.5 py-1 rounded-lg text-xs font-bold border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors ${className}`}
      title="Estimated display only - you're always charged in NGN"
    >
      {currency}
    </button>
  );
}
