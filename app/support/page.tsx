'use client';
import { useState, useEffect, ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { TELEGRAM_URL, WHATSAPP_CHANNEL_URL } from '@/lib/contactLinks';

interface TicketMessage {
  sender: 'user' | 'admin';
  message: string;
  attachmentUrl?: string;
  createdAt: string;
  category?: string;
}

interface Ticket {
  _id: string;
  subject: string;
  status: 'open' | 'pending' | 'closed';
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
  userUnread?: boolean;
  kind?: 'support' | 'receipts';
}

const STATUS_LABEL: Record<Ticket['status'], string> = {
  open: 'Awaiting your reply',
  pending: 'Awaiting support',
  closed: 'Closed',
};

const STATUS_COLOR: Record<Ticket['status'], string> = {
  open: 'bg-blue-100 text-blue-700',
  pending: 'bg-yellow-100 text-yellow-700',
  closed: 'bg-gray-200 text-gray-600',
};

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}

export default function SupportPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'channels' | 'tickets'>('channels');

  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<string | null>(null);
  const [replying, setReplying] = useState(false);

  const [showNewForm, setShowNewForm] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newAttachment, setNewAttachment] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5MB

  // Shared by both the new-ticket form and the reply form - reads an
  // image file as a base64 data URI (that's what attachmentUrl stores,
  // per models/Ticket.ts) with a size and type cap enforced client-side
  // before it's ever sent.
  const handleImageSelect = (
    e: ChangeEvent<HTMLInputElement>,
    setAttachment: (value: string | null) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow selecting the same file again later
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select an image file.');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError('Image is too large - please use one under 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => setAttachment(reader.result as string);
    reader.onerror = () => setError('Failed to read the image. Please try again.');
    reader.readAsDataURL(file);
  };

  const authedFetch = (url: string, opts: RequestInit = {}) => {
    const token = localStorage.getItem('token');
    return fetch(url, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(opts.headers || {}),
      },
    });
  };

  const loadTickets = async () => {
    try {
      setLoading(true);
      setError('');
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login');
        return;
      }
      const res = await authedFetch('/api/support/tickets');
      const data = await res.json();
      if (data.success) {
        setTickets(data.tickets);
      } else {
        setError(data.error || 'Failed to load tickets');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const openTicket = async (id: string) => {
    try {
      const res = await authedFetch(`/api/support/tickets/${id}`);
      const data = await res.json();
      if (data.success) setSelectedTicket(data.ticket);
    } catch {
      // silent - the list view still works even if a single fetch fails
    }
  };

  const handleCreateTicket = async () => {
    if (!newSubject.trim() || !newMessage.trim()) {
      setError('Subject and message are required');
      return;
    }
    try {
      setCreating(true);
      setError('');
      const res = await authedFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject: newSubject.trim(),
          message: newMessage.trim(),
          attachmentUrl: newAttachment || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setNewSubject('');
        setNewMessage('');
        setNewAttachment(null);
        setShowNewForm(false);
        await loadTickets();
        setSelectedTicket(data.ticket);
      } else {
        setError(data.error || 'Failed to create ticket');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleReply = async () => {
    if (!selectedTicket || !replyText.trim()) return;
    try {
      setReplying(true);
      const res = await authedFetch(`/api/support/tickets/${selectedTicket._id}`, {
        method: 'POST',
        body: JSON.stringify({ message: replyText.trim(), attachmentUrl: replyAttachment || undefined }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedTicket(data.ticket);
        setReplyText('');
        setReplyAttachment(null);
        loadTickets();
      } else {
        setError(data.error || 'Failed to send reply');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    } finally {
      setReplying(false);
    }
  };

  if (selectedTicket) {
    return (
      <Shell>
      <div className="max-w-2xl mx-auto p-4 pt-8">
        <button
          onClick={() => setSelectedTicket(null)}
          className="text-gray-500 hover:text-gray-800 text-sm mb-4 flex items-center gap-1"
        >
          ← Back to tickets
        </button>

        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-xl font-bold text-gray-800">{selectedTicket.subject}</h1>
            <span className={`text-xs font-semibold px-3 py-1 rounded-full ${STATUS_COLOR[selectedTicket.status]}`}>
              {selectedTicket.kind === 'receipts' ? 'Order updates' : STATUS_LABEL[selectedTicket.status]}
            </span>
          </div>

          <div className="space-y-3 mb-6">
            {selectedTicket.messages.map((m, i) => (
              m.category ? (
                <div key={i} className="max-w-[92%]">
                  <div className="p-3 rounded-xl bg-white border border-gray-200 shadow-sm">
                    <p className="text-sm text-gray-800 whitespace-pre-wrap">{m.message}</p>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Support Team · {new Date(m.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                  <span className="inline-block text-[10px] font-semibold text-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] rounded-full px-2 py-0.5 mt-1">
                    🏷 {m.category}
                  </span>
                </div>
              ) : (
              <div
                key={i}
                className={`p-3 rounded-lg max-w-[85%] ${
                  m.sender === 'admin'
                    ? 'bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] border border-[color-mix(in_srgb,var(--primary)_20%,transparent)] ml-auto text-right'
                    : 'bg-gray-100 border border-gray-200'
                }`}
              >
                <p className="text-xs text-gray-500 mb-1">{m.sender === 'admin' ? 'Support' : 'You'}</p>
                <p className="text-sm text-gray-800 whitespace-pre-wrap">{m.message}</p>
                {m.attachmentUrl && (
                  <a href={m.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-block mt-2">
                    <img
                      src={m.attachmentUrl}
                      alt="Attachment"
                      className="max-w-[200px] max-h-[200px] rounded-lg border border-gray-300"
                    />
                  </a>
                )}
              </div>
              )
            ))}
          </div>

          {selectedTicket.status !== 'closed' && (
            <div className="space-y-2">
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Type your reply..."
                rows={3}
                className="w-full p-3 bg-gray-50 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[var(--primary)] outline-none transition"
              />
              {replyAttachment && (
                <div className="relative inline-block">
                  <img src={replyAttachment} alt="Attachment preview" className="h-20 rounded-lg border border-gray-200" />
                  <button
                    onClick={() => setReplyAttachment(null)}
                    aria-label="Remove image"
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-gray-800 text-white text-xs flex items-center justify-center"
                  >
                    ✕
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="text-sm text-gray-500 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1 border border-gray-200 rounded-lg px-3 py-2">
                  📎 {replyAttachment ? 'Change image' : 'Attach screenshot'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageSelect(e, setReplyAttachment)}
                  />
                </label>
                <button
                  onClick={handleReply}
                  disabled={replying || !replyText.trim()}
                  className="bg-[var(--primary)] hover:bg-[var(--primary-dark)] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2 px-4 rounded-lg transition-colors"
                >
                  {replying ? 'Sending...' : 'Send Reply'}
                </button>
              </div>
            </div>
          )}
          {selectedTicket.status === 'closed' && (
            <p className="text-sm text-gray-500 italic">This ticket is closed. Open a new ticket if you need further help.</p>
          )}
        </div>
      </div>
      </Shell>
    );
  }

  return (
    <Shell>
    <div className="max-w-2xl mx-auto p-4 pt-8">
      <div className="text-center mb-6">
        <span className="inline-flex w-14 h-14 rounded-full bg-[color-mix(in_srgb,var(--primary)_18%,transparent)] items-center justify-center text-2xl mb-3">🎧</span>
        <h1 className="text-2xl md:text-3xl font-bold text-gray-800">Support Center</h1>
        <p className="text-sm text-gray-500 mt-1">We&apos;re here to help! Reach out on our channels or open a secure in-app ticket.</p>
      </div>

      <div className="flex rounded-xl card p-1 mb-6" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'channels'}
          onClick={() => setTab('channels')}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'channels' ? 'bg-[var(--primary)] text-white' : 'text-gray-500'
          }`}
        >
          Contact Channels
        </button>
        <button
          role="tab"
          aria-selected={tab === 'tickets'}
          onClick={() => setTab('tickets')}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'tickets' ? 'bg-[var(--primary)] text-white' : 'text-gray-500'
          }`}
        >
          My Tickets{tickets.some((t) => t.userUnread) ? ` (${tickets.filter((t) => t.userUnread).length} new)` : ''}
        </button>
      </div>

      {tab === 'channels' && (
        <div className="space-y-3 mb-6">
          {TELEGRAM_URL && (
          <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="card p-4 flex items-center gap-3 hover:border-[var(--primary)] transition-colors">
            <span className="w-10 h-10 rounded-xl bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] flex items-center justify-center text-xl">✈️</span>
            <div className="flex-1">
              <p className="font-bold text-gray-800 text-sm">Telegram</p>
              <p className="text-xs text-gray-500">Updates, announcements and restocks</p>
            </div>
            <span className="text-xs font-semibold text-[var(--primary)]">Join →</span>
          </a>
          )}
          {WHATSAPP_CHANNEL_URL && (
          <a href={WHATSAPP_CHANNEL_URL} target="_blank" rel="noopener noreferrer" className="card p-4 flex items-center gap-3 hover:border-[var(--primary)] transition-colors">
            <span className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center text-xl">💬</span>
            <div className="flex-1">
              <p className="font-bold text-gray-800 text-sm">WhatsApp Channel</p>
              <p className="text-xs text-gray-500">Restock updates and new services</p>
            </div>
            <span className="text-xs font-semibold text-[var(--primary)]">Join →</span>
          </a>
          )}
          <button onClick={() => setTab('tickets')} className="w-full text-left card p-4 flex items-center gap-3 hover:border-[var(--primary)] transition-colors">
            <span className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center text-xl">🎫</span>
            <div className="flex-1">
              <p className="font-bold text-gray-800 text-sm">Open a support ticket</p>
              <p className="text-xs text-gray-500">Best for order problems - we reply inside the app</p>
            </div>
            <span className="text-xs font-semibold text-[var(--primary)]">Open →</span>
          </button>
          <Link href="/how-to-login" className="card p-4 flex items-center gap-3 hover:border-[var(--primary)] transition-colors">
            <span className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-xl">📖</span>
            <div className="flex-1">
              <p className="font-bold text-gray-800 text-sm">How to log in to purchased accounts</p>
              <p className="text-xs text-gray-500">Step-by-step guide and safety tips</p>
            </div>
            <span className="text-xs font-semibold text-[var(--primary)]">Read →</span>
          </Link>

          <div className="card p-4">
            <p className="text-sm font-bold text-gray-800 mb-2">💡 Quick tips for faster support</p>
            <ul className="text-xs text-gray-500 space-y-1 list-disc pl-4">
              <li>Include your order number in every request</li>
              <li>Attach a screenshot of any error you see</li>
              <li>Tell us what you expected and what happened instead</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'tickets' && (
      <>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            Support Tickets
            {tickets.some((t) => t.userUnread) && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-500 text-white">
                {tickets.filter((t) => t.userUnread).length} new
              </span>
            )}
          </h1>
        <button
          onClick={() => setShowNewForm((v) => !v)}
          className="bg-[var(--primary)] hover:bg-[var(--primary-dark)] text-white font-semibold py-2 px-4 rounded-lg transition-colors text-sm"
        >
          {showNewForm ? 'Cancel' : '+ New Ticket'}
        </button>
      </div>

      {error && <p className="text-sm text-red-500 mb-4">{error}</p>}

      {showNewForm && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm mb-6 space-y-3">
          <input
            type="text"
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            placeholder="Subject"
            className="w-full p-3 bg-gray-50 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[var(--primary)] outline-none transition"
          />
          <textarea
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Describe your issue..."
            rows={4}
            className="w-full p-3 bg-gray-50 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[var(--primary)] outline-none transition"
          />
          {newAttachment && (
            <div className="relative inline-block">
              <img src={newAttachment} alt="Attachment preview" className="h-20 rounded-lg border border-gray-200" />
              <button
                onClick={() => setNewAttachment(null)}
                aria-label="Remove image"
                className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-gray-800 text-white text-xs flex items-center justify-center"
              >
                ✕
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-500 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1 border border-gray-200 rounded-lg px-3 py-2">
              📎 {newAttachment ? 'Change image' : 'Attach screenshot'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImageSelect(e, setNewAttachment)}
              />
            </label>
            <button
              onClick={handleCreateTicket}
              disabled={creating}
              className="bg-[var(--primary)] hover:bg-[var(--primary-dark)] disabled:opacity-50 text-white font-semibold py-2 px-4 rounded-lg transition-colors text-sm"
            >
              {creating ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-gray-500 text-sm">Loading tickets...</p>
      ) : tickets.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center text-gray-500 text-sm">
          No tickets yet. Open one if you need help.
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <button
              key={t._id}
              onClick={() => openTicket(t._id)}
              className="w-full text-left bg-white border border-gray-200 rounded-xl p-4 hover:border-[var(--primary)] transition-colors flex items-center justify-between"
            >
              <div className="flex items-center gap-2">
                    {t.userUnread && (
                      <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" aria-label="Unread reply" />
                    )}
                    <div>
                <p className="font-semibold text-gray-800">{t.subject}</p>
                <p className="text-xs text-gray-400 mt-1">{new Date(t.updatedAt).toLocaleString()}</p>
              </div>
                  </div>
              <span className={`text-xs font-semibold px-3 py-1 rounded-full whitespace-nowrap ${STATUS_COLOR[t.status]}`}>
                {t.kind === 'receipts' ? 'Order updates' : STATUS_LABEL[t.status]}
              </span>
            </button>
          ))}
        </div>
      )}
      </>
      )}
    </div>
    </Shell>
  );
}
