'use client';
import { useState, useEffect } from 'react';

interface Reply {
  sender: 'user' | 'admin';
  message: string;
  createdAt: string;
}

interface Dispute {
  _id: string;
  userId: { name?: string; email?: string } | null;
  productName: string;
  description: string;
  images: string[];
  status: 'pending' | 'resolved' | 'rejected';
  replies: Reply[];
  createdAt: string;
  updatedAt: string;
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  resolved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};

export default function AdminLogDisputesPage() {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Dispute | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'resolved' | 'rejected'>('pending');
  const [replyMessage, setReplyMessage] = useState('');
  const [sending, setSending] = useState(false);

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
  };

  useEffect(() => {
    fetchDisputes();
  }, []);

  const fetchDisputes = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/log-disputes', authHeaders());
      const data = await res.json();
      if (data.success) setDisputes(data.disputes);
    } catch {}
    setLoading(false);
  };

  const openDispute = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/log-disputes/${id}`, authHeaders());
      const data = await res.json();
      if (data.success) setSelected(data.dispute);
    } catch {}
  };

  const sendReply = async (statusOverride?: string) => {
    if (!selected) return;
    if (!replyMessage.trim() && !statusOverride) return;
    setSending(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/admin/log-disputes/${selected._id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: replyMessage, status: statusOverride }),
      });
      const data = await res.json();
      if (data.success) {
        setSelected(data.dispute);
        setReplyMessage('');
        fetchDisputes();
      }
    } catch {}
    setSending(false);
  };

  const filtered = filter === 'all' ? disputes : disputes.filter((d) => d.status === filter);

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-1">Log Disputes</h1>
      <p className="text-gray-500 text-sm mb-6">Customer reports of bad logs/accounts, with attached screenshots.</p>

      <div className="flex gap-2 mb-4">
        {(['pending', 'resolved', 'rejected', 'all'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold capitalize ${
              filter === f ? 'bg-[var(--primary)] text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : filtered.length === 0 ? (
        <p className="text-gray-500">No {filter !== 'all' ? filter : ''} disputes.</p>
      ) : (
        <div className="space-y-2">
          {filtered.map((d) => (
            <button
              key={d._id}
              onClick={() => openDispute(d._id)}
              className="w-full text-left card p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex justify-between items-start gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-800 truncate">{d.productName}</p>
                  <p className="text-sm text-gray-500 truncate">{d.description}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {d.userId?.name || d.userId?.email || 'Unknown user'} · {new Date(d.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap ${STATUS_COLORS[d.status]}`}>
                  {d.status}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-800">{selected.productName}</h3>
                <p className="text-xs text-gray-400">{selected.userId?.name || selected.userId?.email}</p>
              </div>
              <span className={`text-xs font-semibold px-2 py-1 rounded-full ${STATUS_COLORS[selected.status]}`}>
                {selected.status}
              </span>
            </div>
            <p className="text-sm text-gray-700 mb-3">{selected.description}</p>

            {selected.images?.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {selected.images.map((img, i) => (
                  <a key={i} href={img} target="_blank" rel="noopener noreferrer">
                    <img src={img} alt="Attachment" className="h-20 w-20 object-cover rounded-lg border border-gray-200" />
                  </a>
                ))}
              </div>
            )}

            {selected.replies?.length > 0 && (
              <div className="space-y-2 mb-4 border-t border-gray-100 pt-3">
                {selected.replies.map((r, i) => (
                  <div key={i} className={`text-sm p-2 rounded-lg ${r.sender === 'admin' ? 'bg-primary-50 text-gray-800' : 'bg-gray-50 text-gray-700'}`}>
                    <p className="text-xs font-semibold text-gray-400 mb-0.5">{r.sender === 'admin' ? 'You' : 'Customer'}</p>
                    {r.message}
                  </div>
                ))}
              </div>
            )}

            <textarea
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              className="input-field text-sm"
              rows={3}
              placeholder="Reply to the customer (optional if just changing status)..."
            />

            <div className="flex gap-2 mt-3">
              <button onClick={() => setSelected(null)} className="flex-1 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-semibold">
                Close
              </button>
              <button
                onClick={() => sendReply('rejected')}
                disabled={sending}
                className="flex-1 py-2 rounded-lg border border-red-200 text-red-600 text-sm font-semibold disabled:opacity-50"
              >
                Reject
              </button>
              <button
                onClick={() => sendReply('resolved')}
                disabled={sending}
                className="flex-1 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold disabled:opacity-50"
              >
                Resolve
              </button>
            </div>
            <button
              onClick={() => sendReply()}
              disabled={sending || !replyMessage.trim()}
              className="w-full mt-2 btn-primary text-sm disabled:opacity-50"
            >
              {sending ? 'Sending...' : 'Send Reply Only'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
