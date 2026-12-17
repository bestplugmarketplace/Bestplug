'use client';
import { useState, useEffect, Suspense } from 'react';
import RateExperience from '@/components/RateExperience';
import { useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import Link from 'next/link';

function isVideoUrl(url: string) {
  return /youtube\.com|youtu\.be|vimeo\.com/.test(url);
}

function toEmbedUrl(url: string) {
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  return url;
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="ml-2 shrink-0 px-2 py-1 text-xs rounded bg-white border border-gray-200 text-[var(--primary)] hover:bg-green-50 font-semibold"
    >
      {copied ? 'Copied' : label}
    </button>
  );
}

function statusBadge(status: string) {
  const styles =
    status === 'success'
      ? 'text-green-700 border-green-200 bg-green-50 dark:text-green-300 dark:border-green-800 dark:bg-green-900/30'
      : status === 'pending'
        ? 'text-amber-700 border-amber-200 bg-amber-50 dark:text-amber-300 dark:border-amber-800 dark:bg-amber-900/30'
        : 'text-red-700 border-red-200 bg-red-50 dark:text-red-300 dark:border-red-800 dark:bg-red-900/30';
  const dot =
    status === 'success' ? 'bg-green-500' : status === 'pending' ? 'bg-amber-500 animate-pulse' : 'bg-red-500';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs border shrink-0 ${styles}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      {status.toUpperCase()}
    </span>
  );
}

function typeIcon(type: string) {
  if (type === 'account_purchase') return '🗃️';
  if (type === 'smm') return '🚀';
  if (type === 'premium_order') return '💎';
  return '🧾';
}

function accountDataToText(accountData: any): string {
  if (!accountData) return '';
  if (typeof accountData !== 'object') return String(accountData);
  return Object.entries(accountData)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join('\n');
}

function typeLabel(type: string) {
  if (type === 'account_purchase') return 'Account / Log';
  if (type === 'smm') return 'SMM Order';
  if (type === 'premium_order') return 'Premium & Coins';
  return type;
}

function renderAccountData(accountData: any) {
  if (!accountData) return null;
  const entries = typeof accountData === 'object' ? Object.entries(accountData) : [['Details', accountData]];
  return (
    <div className="space-y-2">
      {entries.map(([key, value]) => {
        const text = String(value);
        const isDataUri = /^data:[^;]+;base64,/.test(text);
        const isUrl = /^https?:\/\//i.test(text);
        return (
          <div key={key} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
            <p className="text-gray-400 text-[10px] uppercase font-semibold mb-1">{key}</p>
            {isDataUri ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-600 text-sm">
                  📄 Document (.{text.match(/^data:([^;]+);/)?.[1]?.split('/')[1] || 'file'})
                </span>
                <a
                  href={text}
                  download="file"
                  className="shrink-0 px-2 py-1 text-xs rounded bg-white border border-gray-200 text-[var(--primary)] hover:bg-green-50 font-semibold"
                >
                  Download
                </a>
              </div>
            ) : isUrl ? (
              <div className="flex items-start justify-between gap-2">
                <span className="text-gray-800 text-sm break-all">{text}</span>
                <a
                  href={text}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 px-2 py-1 text-xs rounded bg-white border border-gray-200 text-[var(--primary)] hover:bg-green-50 font-semibold"
                >
                  Open
                </a>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2">
                <span className="text-gray-800 text-sm break-all whitespace-pre-wrap">{text}</span>
                <CopyButton text={text} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function OrdersInner() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get('highlight');

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(highlightId);

  const [refillingId, setRefillingId] = useState<string | null>(null);
  const [checkingStatusId, setCheckingStatusId] = useState<string | null>(null);
  const [statusResult, setStatusResult] = useState<Record<string, { status: string; startCount: number | null; remains: number | null }>>({});

  const [reportingOrder, setReportingOrder] = useState<any>(null);
  const [reportDescription, setReportDescription] = useState('');
  const [reportImages, setReportImages] = useState<string[]>([]);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportSuccess, setReportSuccess] = useState(false);

  const readImageAsDataUri = (file: File) => {
    if (reportImages.length >= 4) {
      setReportError('Maximum 4 images.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setReportImages((prev) => [...prev, reader.result as string]);
    reader.readAsDataURL(file);
  };

  const submitReport = async () => {
    if (!reportingOrder || !reportDescription.trim()) {
      setReportError('Please describe the issue.');
      return;
    }
    const token = localStorage.getItem('token');
    if (!token) {
      setReportError('Please login.');
      return;
    }
    setReportSubmitting(true);
    setReportError('');
    try {
      const res = await fetch('/api/disputes/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          transactionId: reportingOrder._id,
          description: reportDescription.trim(),
          images: reportImages,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setReportSuccess(true);
      } else {
        setReportError(data.error || 'Failed to submit report');
      }
    } catch (err: any) {
      setReportError('Network error: ' + err.message);
    }
    setReportSubmitting(false);
  };

  const closeReportModal = () => {
    setReportingOrder(null);
    setReportDescription('');
    setReportImages([]);
    setReportError('');
    setReportSuccess(false);
  };

  const checkSmmStatus = async (orderId: string) => {
    setCheckingStatusId(orderId);
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`/api/smm/status?transactionId=${orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setStatusResult((prev) => ({ ...prev, [orderId]: { status: data.status, startCount: data.startCount, remains: data.remains } }));
      } else {
        alert(data.error || 'Could not check status');
      }
    } catch (err: any) {
      alert('Network error: ' + err.message);
    }
    setCheckingStatusId(null);
  };

  const requestRefill = async (orderId: string) => {
    if (!window.confirm('Request a free refill for this order?')) return;
    setRefillingId(orderId);
    const token = localStorage.getItem('token');
    try {
      const res = await fetch('/api/smm/refill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ transactionId: orderId }),
      });
      const data = await res.json();
      if (data.success) {
        setOrders((prev) =>
          prev.map((o) => (o._id === orderId ? { ...o, metadata: { ...o.metadata, refillRequestId: data.refillId } } : o))
        );
      } else {
        alert(data.error || 'Refill request failed');
      }
    } catch (err: any) {
      alert('Network error: ' + err.message);
    }
    setRefillingId(null);
  };

  const fetchOrders = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const res = await fetch('/api/orders', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data.success) {
      setOrders(data.orders);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
            ← Back to Dashboard
          </Link>

          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl md:text-4xl font-bold text-gray-800">My Orders</h1>
              <p className="text-sm text-gray-500 mt-1">View and manage your purchased accounts, logs and orders.</p>
            </div>
            <button
              onClick={() => {
                setLoading(true);
                fetchOrders();
              }}
              className="shrink-0 px-3 py-2 rounded-lg card text-xs font-semibold text-[var(--primary)]"
            >
              ↻ Refresh
            </button>
          </div>

          <RateExperience />

          <div className="flex flex-wrap gap-3 mb-6 text-xs">
            <Link href="/numbers" className="text-[var(--primary)] font-semibold hover:underline">
              Looking for virtual numbers? View Numbers History →
            </Link>
            <span className="text-gray-300">|</span>
            <Link href="/history" className="text-[var(--primary)] font-semibold hover:underline">
              Looking for wallet funding/bonuses? View Transaction History →
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2].map((n) => (
                <div key={n} className="h-28 rounded-xl card animate-pulse" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="card text-center py-10">
              <p className="text-5xl mb-3">🧾</p>
              <p className="text-gray-700 font-semibold mb-1">No orders yet</p>
              <p className="text-gray-500 text-sm mb-4">Once you buy an account, log, or SMM service, it'll show up here.</p>
              <Link href="/accounts" className="btn-primary inline-block px-6 py-2">
                Browse Accounts
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order: any) => {
                const hasDetails = order.type === 'account_purchase' && order.metadata?.accountData;
                const isExpanded = expandedId === order._id;
                return (
                  <div
                    key={order._id}
                    id={`order-${order._id}`}
                    className={`card p-4 ${highlightId === order._id ? 'ring-2 ring-green-300' : ''}`}
                  >
                    <div className="flex justify-between items-start gap-3 mb-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-10 h-10 shrink-0 rounded-xl bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] flex items-center justify-center text-xl">
                          {typeIcon(order.type)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-400 uppercase mb-0.5">
                            {typeLabel(order.type)} · #{String(order._id).slice(-6)}
                          </p>
                          <p className="text-gray-800 font-medium break-words">{order.description}</p>
                        </div>
                      </div>
                      {statusBadge(order.status)}
                    </div>

                    <div className="flex justify-between items-center text-sm mt-3">
                      <span className="text-gray-400">{new Date(order.createdAt).toLocaleString()}</span>
                      <span className="text-[var(--primary)] font-bold">₦{order.amount?.toLocaleString()}</span>
                    </div>

                    {hasDetails && (
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : order._id)}
                        className="mt-3 text-[var(--primary)] text-xs font-semibold hover:underline"
                      >
                        {isExpanded ? 'Hide Details ▲' : 'View Logs ▼'}
                      </button>
                    )}

                    {order.type === 'account_purchase' && order.metadata?.productId && (
                      <Link
                        href={`/accounts/${order.metadata.productId}`}
                        className="mt-3 ml-4 inline-block text-[var(--primary)] text-xs font-semibold hover:underline"
                      >
                        ↺ Buy Again
                      </Link>
                    )}

                    {order.type === 'account_purchase' && order.status === 'success' && order.metadata?.productId && (
                      <Link
                        href={`/accounts/${order.metadata.productId}#ratings`}
                        className="mt-3 ml-4 inline-block text-amber-600 text-xs font-semibold hover:underline"
                      >
                        ★ Rate
                      </Link>
                    )}

                    {order.type === 'account_purchase' && (
                      <button
                        onClick={() => setReportingOrder(order)}
                        className="mt-3 ml-4 text-red-500 text-xs font-semibold hover:underline"
                      >
                        ⚠ Report Issue
                      </button>
                    )}

                    {order.type === 'smm' && order.metadata?.serviceId && (
                      <Link
                        href={`/smm?service=${encodeURIComponent(order.metadata.serviceId)}${order.metadata.link ? `&link=${encodeURIComponent(order.metadata.link)}` : ''}${order.metadata.quantity ? `&qty=${order.metadata.quantity}` : ''}`}
                        className="mt-3 mr-4 inline-block text-[var(--primary)] text-xs font-semibold hover:underline"
                      >
                        ↺ Order Again
                      </Link>
                    )}

                    {order.type === 'premium_order' && order.metadata?.productId && (
                      <Link
                        href={`/premium?product=${order.metadata.productId}${order.metadata.optionId ? `&option=${order.metadata.optionId}` : ''}`}
                        className="mt-3 mr-4 inline-block text-[var(--primary)] text-xs font-semibold hover:underline"
                      >
                        ↺ Order Again
                      </Link>
                    )}

                    {order.type === 'smm' && order.metadata?.refillEligible && (
                      order.metadata?.refillRequestId ? (
                        <span className="mt-3 inline-block text-xs font-semibold text-green-600">✓ Refill requested</span>
                      ) : (
                        <button
                          onClick={() => requestRefill(order._id)}
                          disabled={refillingId === order._id}
                          className="mt-3 text-[var(--primary)] text-xs font-semibold hover:underline disabled:opacity-50"
                        >
                          {refillingId === order._id ? 'Requesting...' : 'Request Refill'}
                        </button>
                      )
                    )}

                    {order.type === 'smm' && (
                      <div className="mt-3">
                        <button
                          onClick={() => checkSmmStatus(order._id)}
                          disabled={checkingStatusId === order._id}
                          className="text-[var(--primary)] text-xs font-semibold hover:underline disabled:opacity-50"
                        >
                          {checkingStatusId === order._id ? 'Checking...' : 'Check Delivery Status'}
                        </button>
                        {statusResult[order._id] && (
                          <p className="text-xs text-gray-500 mt-1">
                            Status: <span className="font-semibold text-gray-700">{statusResult[order._id].status}</span>
                            {statusResult[order._id].remains !== null && ` · ${statusResult[order._id].remains} remaining`}
                            {statusResult[order._id].startCount !== null && ` · started at ${statusResult[order._id].startCount}`}
                          </p>
                        )}
                      </div>
                    )}

                    {order.metadata?.productType === 'physical' && (
                      <div className="mt-2 ml-4">
                        {order.metadata?.shipped ? (
                          <span className="inline-block text-xs font-semibold px-2 py-1 rounded-full bg-blue-100 text-blue-700">
                            🚚 Shipped{order.metadata?.trackingInfo ? ` - ${order.metadata.trackingInfo}` : ''}
                          </span>
                        ) : (
                          <span className="inline-block text-xs font-semibold px-2 py-1 rounded-full bg-gray-100 text-gray-500">
                            ⏳ Awaiting shipment
                          </span>
                        )}
                      </div>
                    )}

                    {hasDetails && isExpanded && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        {order.metadata?.category && (
                          <p className="text-xs text-[var(--primary)] font-semibold mb-2">{order.metadata.category}</p>
                        )}
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-gray-800 font-bold text-sm">Account Details</h4>
                          <CopyButton text={accountDataToText(order.metadata.accountData)} label="Copy All" />
                        </div>
                        <Link href="/how-to-login" className="inline-block text-[var(--primary)] text-xs font-semibold hover:underline mb-2">
                          📖 How do I log in to this account?
                        </Link>
                        <div className="bg-white rounded-lg p-3 mb-3 border border-gray-100">
                          {renderAccountData(order.metadata.accountData)}
                        </div>
                        {order.metadata?.instructions && (
                          <>
                            <h4 className="text-gray-800 font-bold text-sm mb-2">Instructions</h4>
                            <p className="text-gray-600 whitespace-pre-line text-xs mb-3">{order.metadata.instructions}</p>
                          </>
                        )}
                        {order.metadata?.video && (
                          <>
                            <h4 className="text-gray-800 font-bold text-sm mb-2">Video Tutorial</h4>
                            {isVideoUrl(order.metadata.video) ? (
                              <div className="aspect-video max-w-md mb-2">
                                <iframe
                                  src={toEmbedUrl(order.metadata.video)}
                                  className="w-full h-full rounded-lg"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                />
                              </div>
                            ) : (
                              <a
                                href={order.metadata.video}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[var(--primary)] text-xs font-semibold hover:underline"
                              >
                                Watch Tutorial
                              </a>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {reportingOrder && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-2xl p-6 max-w-md w-full max-h-[85vh] overflow-y-auto">
                {reportSuccess ? (
                  <>
                    <h3 className="text-lg font-bold text-gray-800 mb-2">Report Submitted</h3>
                    <p className="text-sm text-gray-600 mb-4">
                      We've received your report and will review it. You'll hear back once it's resolved.
                    </p>
                    <button onClick={closeReportModal} className="w-full btn-primary">
                      Done
                    </button>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-bold text-gray-800 mb-1">Report an Issue</h3>
                    <p className="text-xs text-gray-500 mb-3">
                      {reportingOrder.description} - describe what's wrong, and attach a screenshot if you have one (e.g. a login error or suspended message).
                    </p>
                    <textarea
                      value={reportDescription}
                      onChange={(e) => setReportDescription(e.target.value)}
                      className="input-field text-sm"
                      rows={4}
                      placeholder="e.g. The password doesn't work, account shows as suspended"
                    />
                    <div className="flex flex-wrap gap-2 mt-3">
                      {reportImages.map((img, i) => (
                        <div key={i} className="relative">
                          <img src={img} alt="Attachment" className="h-16 w-16 object-cover rounded-lg border border-gray-200" />
                          <button
                            onClick={() => setReportImages((prev) => prev.filter((_, idx) => idx !== i))}
                            className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                      {reportImages.length < 4 && (
                        <label className="h-16 w-16 flex items-center justify-center border-2 border-dashed border-gray-300 rounded-lg cursor-pointer text-gray-400 hover:border-[var(--primary)] hover:text-[var(--primary)] text-2xl">
                          +
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) readImageAsDataUri(file);
                            }}
                          />
                        </label>
                      )}
                    </div>
                    {reportError && <p className="text-xs text-red-600 mt-2">{reportError}</p>}
                    <div className="flex gap-2 mt-4">
                      <button onClick={closeReportModal} className="flex-1 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-semibold">
                        Cancel
                      </button>
                      <button
                        onClick={submitReport}
                        disabled={reportSubmitting || !reportDescription.trim()}
                        className="flex-1 btn-primary text-sm disabled:opacity-50"
                      >
                        {reportSubmitting ? 'Submitting...' : 'Submit Report'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={null}>
      <OrdersInner />
    </Suspense>
  );
}
