'use client';
import { useSyncExternalStore } from 'react';

// Tiny shared store of the customer's back-in-stock requests, so a page with
// many sold-out cards makes ONE request for the list instead of one per card.

export type AlertType = 'account' | 'catalog';

/** Which kind of product an id belongs to, or null if alerts aren't supported for it. */
export function alertTypeFor(productId: string): AlertType | null {
  const id = String(productId || '');
  if (id.startsWith('buyacc2_')) return 'account';
  if (id.startsWith('buyacc1_')) return null;
  return /^[a-f0-9]{24}$/i.test(id) ? 'catalog' : null;
}

const key = (type: AlertType, productId: string) => `${type}:${productId}`;
let keys = new Set<string>();
let loaded = false;
let loading = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function token(): string | null {
  try {
    return localStorage.getItem('token');
  } catch {
    return null;
  }
}

async function load() {
  if (loaded || loading) return;
  const t = token();
  if (!t) return;
  loading = true;
  try {
    const res = await fetch('/api/stock-alerts', { headers: { Authorization: `Bearer ${t}` } });
    const data = await res.json();
    if (data.success && Array.isArray(data.alerts)) {
      keys = new Set(data.alerts.map((a: any) => key(a.type, a.productId)));
      loaded = true;
      emit();
    }
  } catch {
    // Offline: buttons just show "Notify me"; saving again is harmless.
  } finally {
    loading = false;
  }
}

function subscribeStore(cb: () => void) {
  listeners.add(cb);
  load();
  return () => {
    listeners.delete(cb);
  };
}

export function useHasStockAlert(type: AlertType, productId: string): boolean {
  return useSyncExternalStore(
    subscribeStore,
    () => keys.has(key(type, productId)),
    () => false
  );
}

// One flat shape on purpose: this project compiles with "strict": false, where
// TypeScript does not narrow a true/false-tagged union by `if (r.ok)`.
export interface ToggleOutcome {
  ok: boolean;
  needLogin?: boolean;
  inStock?: boolean;
  error?: string;
}

export async function setStockAlert(type: AlertType, productId: string, on: boolean): Promise<ToggleOutcome> {
  const t = token();
  if (!t) return { ok: false, needLogin: true, error: 'Please log in first.' };
  try {
    const res = await fetch('/api/stock-alerts', {
      method: on ? 'POST' : 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({ productId, type }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) return { ok: false, needLogin: true, error: 'Please log in first.' };
    if (!data.success) return { ok: false, inStock: !!data.inStock, error: data.error || 'Something went wrong. Try again.' };
    const next = new Set(keys);
    if (on) next.add(key(type, productId));
    else next.delete(key(type, productId));
    keys = next;
    emit();
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error. Try again.' };
  }
}
