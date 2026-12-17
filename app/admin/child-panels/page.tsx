'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

interface PanelApplication {
  _id: string;
  name: string;
  email: string;
  panelOwner: {
    status: 'pending' | 'approved' | 'rejected';
    slug: string;
    displayName: string;
    logoUrl?: string;
    prepaidBalance?: number;
    gateway?: { publicKey?: string; mode?: 'live' | 'test'; enabled?: boolean };
  };
  createdAt: string;
}

export default function AdminChildPanelsPage() {
  const [panels, setPanels] = useState<PanelApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
  };

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/child-panels', { headers: authHeaders() });
    const data = await res.json();
    // Defensive filter - same lesson as the tickets-page and
    // domain-requests crashes: never trust every record has the nested
    // shape the UI expects, even when the backend query is supposed to
    // guarantee it.
    if (data.success) setPanels((data.panels || []).filter((p: any) => p?.panelOwner?.slug));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (id: string, action: 'approve' | 'reject') => {
    let rejectionReason = '';
    if (action === 'reject') {
      rejectionReason = window.prompt('Reason for rejection (e.g. slug looks like impersonation):') || '';
    } else if (!window.confirm('Approve this panel? It will go live immediately at its chosen URL.')) {
      return;
    }
    setActingId(id);
    await fetch(`/api/admin/child-panels/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ action, rejectionReason }),
    });
    setActingId(null);
    load();
  };

  const toggleGateway = async (p: PanelApplication) => {
    const on = !p.panelOwner.gateway?.enabled;
    const msg = on
      ? `Switch ON own Paystack for ${p.panelOwner.displayName}?\n\nTheir customers will pay through the reseller's Paystack (BestPlugMarketplace funding is hidden for them), and our price will be taken from the reseller's prepaid balance (now ₦${(p.panelOwner.prepaidBalance || 0).toLocaleString()}).\n\nNote: money their customers already have in their wallets was paid to BestPlugMarketplace - best for new resellers or after those balances are used up.`
      : `Switch OFF own Paystack for ${p.panelOwner.displayName}? Their customers will fund through BestPlugMarketplace again and the reseller earns markup as before.`;
    if (!window.confirm(msg)) return;
    setActingId(p._id);
    const r = await fetch(`/api/admin/child-panels/${p._id}`, { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ action: on ? 'gateway_on' : 'gateway_off' }) });
    const d = await r.json().catch(() => ({}));
    if (!d.success) window.alert(d.error || 'Failed');
    setActingId(null);
    load();
  };

  const pending = panels.filter((p) => p.panelOwner.status === 'pending');
  const reviewed = panels.filter((p) => p.panelOwner.status !== 'pending');

  return (
    <div className="max-w-3xl mx-auto p-4 pt-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Child Panel Applications</h1>
        <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-800">
          ← Admin Home
        </Link>
      </div>

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : (
        <>
          <h2 className="font-semibold text-gray-700 mb-3">Pending ({pending.length})</h2>
          {pending.length === 0 ? (
            <p className="text-sm text-gray-400 mb-6">Nothing pending.</p>
          ) : (
            <div className="space-y-3 mb-8">
              {pending.map((p) => (
                <div key={p._id} className="border border-amber-200 bg-amber-50 rounded-xl p-4">
                  <div className="flex gap-3">
                    {p.panelOwner.logoUrl && <img src={p.panelOwner.logoUrl} alt="" className="w-12 h-12 object-cover rounded-lg" />}
                    <div>
                      <p className="font-semibold text-gray-800">{p.panelOwner.displayName}</p>
                      <p className="text-xs text-gray-500">/shop/{p.panelOwner.slug}</p>
                      <p className="text-xs text-gray-500">{p.name} ({p.email})</p>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={() => act(p._id, 'approve')}
                      disabled={actingId === p._id}
                      className="bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => act(p._id, 'reject')}
                      disabled={actingId === p._id}
                      className="bg-red-100 hover:bg-red-200 text-red-700 text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <h2 className="font-semibold text-gray-700 mb-3">Reviewed</h2>
          {reviewed.length === 0 ? (
            <p className="text-sm text-gray-400">None yet.</p>
          ) : (
            <div className="space-y-2">
              {reviewed.map((p) => (
                <div key={p._id} className="border border-gray-100 rounded-lg p-3 text-sm">
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-semibold text-gray-700">{p.panelOwner.displayName} (/shop/{p.panelOwner.slug})</span>
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full ${p.panelOwner.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {p.panelOwner.status}
                    </span>
                  </div>
                  {p.panelOwner.status === 'approved' && (
                    <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-gray-100">
                      <span className="text-xs text-gray-500">
                        Own Paystack:{' '}
                        {p.panelOwner.gateway?.publicKey ? (
                          <b className={p.panelOwner.gateway?.enabled ? 'text-green-700' : 'text-gray-700'}>
                            {p.panelOwner.gateway?.enabled ? 'ON' : 'connected, off'}
                            {p.panelOwner.gateway?.mode === 'test' ? ' (test keys)' : ''}
                          </b>
                        ) : (
                          <b className="text-gray-400">not connected</b>
                        )}
                        {' · '}Prepaid ₦{(p.panelOwner.prepaidBalance || 0).toLocaleString()}
                      </span>
                      {p.panelOwner.gateway?.publicKey && (
                        <button
                          onClick={() => toggleGateway(p)}
                          disabled={actingId === p._id}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-50 ${
                            p.panelOwner.gateway?.enabled ? 'border border-red-200 text-red-600' : 'bg-green-600 text-white'
                          }`}
                        >
                          {p.panelOwner.gateway?.enabled ? 'Turn off' : 'Turn on'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
