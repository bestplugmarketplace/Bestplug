'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

interface DomainRequest {
  _id: string;
  name: string;
  email: string;
  panelOwner: {
    slug: string;
    customDomain: string;
    customDomainStatus: 'requested' | 'quoted' | 'paid' | 'connected' | 'rejected';
    customDomainFee?: number;
    customDomainNote?: string;
  };
}

const STATUS_STYLE: Record<string, string> = {
  requested: 'bg-amber-100 text-amber-700',
  quoted: 'bg-blue-100 text-blue-700',
  paid: 'bg-purple-100 text-purple-700',
  connected: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

export default function AdminDomainRequestsPage() {
  const [requests, setRequests] = useState<DomainRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [feeInput, setFeeInput] = useState<Record<string, string>>({});
  const [noteInput, setNoteInput] = useState<Record<string, string>>({});

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
  };

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/domain-requests', { headers: authHeaders() });
    const data = await res.json();
    // Defensive filter, same lesson as the earlier tickets-page crash -
    // never trust that every record has the nested shape the UI expects,
    // even when the backend query is supposed to guarantee it.
    if (data.success) setRequests((data.requests || []).filter((r: any) => r?.panelOwner?.customDomain));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (id: string, action: 'quote' | 'reject' | 'connect') => {
    if (action === 'connect' && !window.confirm('Confirm you have already connected this domain in Vercel and sent the customer their DNS instructions?')) {
      return;
    }
    setActingId(id);
    await fetch(`/api/admin/domain-requests/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ action, fee: feeInput[id], note: noteInput[id] }),
    });
    setActingId(null);
    load();
  };

  return (
    <div className="max-w-3xl mx-auto p-4 pt-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Custom Domain Requests</h1>
        <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-800">
          ← Admin Home
        </Link>
      </div>
      <p className="text-sm text-gray-500 mb-6">
        Quote a fee based on what the domain costs, and once paid, connect it manually in Vercel + send DNS
        instructions before marking it connected here.
      </p>

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : requests.length === 0 ? (
        <p className="text-sm text-gray-400">No domain requests yet.</p>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <div key={r._id} className="border border-gray-200 rounded-xl p-4 bg-white">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <p className="font-semibold text-gray-800">{r.panelOwner.customDomain}</p>
                  <p className="text-xs text-gray-500">
                    {r.name} ({r.email}) · panel: /shop/{r.panelOwner.slug}
                  </p>
                </div>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full shrink-0 ${STATUS_STYLE[r.panelOwner.customDomainStatus] || ''}`}>
                  {r.panelOwner.customDomainStatus}
                </span>
              </div>

              {r.panelOwner.customDomainStatus === 'requested' && (
                <div className="flex gap-2 mt-2">
                  <input
                    type="number"
                    placeholder="Fee (₦)"
                    value={feeInput[r._id] || ''}
                    onChange={(e) => setFeeInput((prev) => ({ ...prev, [r._id]: e.target.value }))}
                    className="input-field text-sm w-32"
                  />
                  <input
                    placeholder="Note (optional)"
                    value={noteInput[r._id] || ''}
                    onChange={(e) => setNoteInput((prev) => ({ ...prev, [r._id]: e.target.value }))}
                    className="input-field text-sm flex-1"
                  />
                  <button
                    onClick={() => act(r._id, 'quote')}
                    disabled={actingId === r._id || !feeInput[r._id]}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50 shrink-0"
                  >
                    Quote
                  </button>
                  <button
                    onClick={() => act(r._id, 'reject')}
                    disabled={actingId === r._id}
                    className="bg-red-100 hover:bg-red-200 text-red-700 text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50 shrink-0"
                  >
                    Reject
                  </button>
                </div>
              )}

              {r.panelOwner.customDomainStatus === 'quoted' && (
                <p className="text-sm text-blue-700 mt-2">Quoted ₦{r.panelOwner.customDomainFee?.toLocaleString()} - awaiting payment.</p>
              )}

              {r.panelOwner.customDomainStatus === 'paid' && (
                <div className="mt-2">
                  <p className="text-sm text-purple-700 mb-2">
                    Paid ₦{r.panelOwner.customDomainFee?.toLocaleString()} - connect it in Vercel, send DNS instructions, then confirm below.
                  </p>
                  <button
                    onClick={() => act(r._id, 'connect')}
                    disabled={actingId === r._id}
                    className="bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50"
                  >
                    Mark as Connected
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
