'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ToolShell from '@/components/ToolShell';

const lbl = 'block text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5';
const naira = (n: number) => '₦' + n.toLocaleString(undefined, { maximumFractionDigits: 2 });

// Uses the same live service list and prices as the SMM order page, so the
// total here is what the order page will charge.
export default function SmmCalculatorPage() {
  const [services, setServices] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [qty, setQty] = useState('');

  useEffect(() => {
    let token: string | null = null;
    try { token = localStorage.getItem('token'); } catch {}
    fetch('/api/smm/services', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.json())
      .then((d) => (d.success && Array.isArray(d.services) ? setServices(d.services) : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);

  const categories = useMemo(() => [...new Set((services || []).map((s) => s.category || 'Other'))].sort(), [services]);
  const inCategory = useMemo(() => (services || []).filter((s) => (s.category || 'Other') === category), [services, category]);
  const service = inCategory.find((s) => String(s.service) === serviceId);
  const min = parseInt(service?.min) || 1;
  const max = parseInt(service?.max) || 0;
  const n = parseInt(qty, 10) || 0;
  const outOfRange = !!service && n > 0 && (n < min || (max > 0 && n > max));
  const total = service ? (service.rate * n) / 1000 : 0;

  return (
    <ToolShell title="SMM Cost Calculator" intro="See what followers, likes or views will cost before you order. Prices are live.">
      <div className="card p-4 md:p-6 space-y-4">
        {failed ? (
          <p className="text-sm text-gray-600">Prices could not be loaded right now. Please try again shortly.</p>
        ) : !services ? (
          <div className="space-y-3 animate-pulse" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-12 rounded-xl bg-gray-200" />)}</div>
        ) : (
          <>
            <div>
              <label htmlFor="cat" className={lbl}>Category</label>
              <select id="cat" value={category} onChange={(e) => { setCategory(e.target.value); setServiceId(''); }} className="input-field">
                <option value="">Choose a category...</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="svc" className={lbl}>Service</label>
              <select id="svc" value={serviceId} onChange={(e) => setServiceId(e.target.value)} disabled={!category} className="input-field">
                <option value="">{category ? 'Choose a service...' : 'Select a category first'}</option>
                {inCategory.map((s) => <option key={s.service} value={s.service}>{s.name} - {naira(s.rate)}/1000</option>)}
              </select>
              {service && (
                <p className="text-xs text-gray-500 mt-1.5">Min {min.toLocaleString()}{max ? ` · Max ${max.toLocaleString()}` : ''} · {naira(service.rate)} per 1,000</p>
              )}
            </div>
            <div>
              <label htmlFor="qty" className={lbl}>Quantity</label>
              <input id="qty" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 1000" inputMode="numeric" disabled={!service} className="input-field" />
              {outOfRange && <p className="text-xs font-semibold text-red-700 mt-1.5">Quantity must be between {min.toLocaleString()} and {max ? max.toLocaleString() : 'the service maximum'}.</p>}
            </div>
            <div className="pt-4 border-t border-gray-200 flex items-end justify-between">
              <span className="text-sm text-gray-500">Total</span>
              <span className="text-3xl font-bold text-[var(--primary)]">{service && n > 0 && !outOfRange ? naira(total) : '₦0'}</span>
            </div>
            {service ? (
              <Link href={`/smm?service=${encodeURIComponent(String(service.service))}`} className="btn-primary w-full text-center block">Order this service</Link>
            ) : (
              <button disabled className="btn-primary w-full opacity-50">Order this service</button>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
}
