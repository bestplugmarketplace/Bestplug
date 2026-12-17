'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

interface CartItem {
  type: 'account' | 'smm';
  productId: string;
  name: string;
  category?: string;
  unitPrice: number;
  quantity: number;
  link?: string;
}

function itemCost(item: CartItem): number {
  return item.type === 'smm' ? (item.unitPrice * item.quantity) / 1000 : item.unitPrice * item.quantity;
}

export default function CartPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error' | ''>('');
  const [couponCode, setCouponCode] = useState('');
  const [couponResult, setCouponResult] = useState<{ code: string; discountAmount: number } | null>(null);

  const fetchCart = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }
    try {
      const res = await fetch('/api/cart', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setItems(data.items || []);
        setTotal(data.total || 0);
      }
    } catch {
      setMsg('Failed to load cart');
      setMsgType('error');
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchCart();
  }, []);

  const removeItem = async (item: CartItem) => {
    const token = localStorage.getItem('token');
    const res = await fetch('/api/cart', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ productId: item.productId, link: item.link }),
    });
    const data = await res.json();
    if (data.success) {
      setItems(data.items || []);
      setTotal(data.total || 0);
    }
  };

  const handleCheckout = async () => {
    setCheckingOut(true);
    setMsg('');
    const token = localStorage.getItem('token');

    try {
      const res = await fetch('/api/cart/checkout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponCode: couponCode.trim() || undefined }),
      });
      const data = await res.json();

      if (data.couponApplied) {
        setCouponResult(data.couponApplied);
      }

      if (data.success) {
        setMsg('All items purchased successfully! Check your orders.');
        setMsgType('success');
        setItems([]);
        setTotal(0);
      } else if (data.partial) {
        setMsg('Some items were purchased, others failed and were refunded — check details below.');
        setMsgType('error');
        fetchCart();
      } else {
        const firstError = data.results?.[0]?.error || data.error || 'Checkout failed';
        setMsg(firstError);
        setMsgType('error');
        fetchCart();
      }
    } catch {
      setMsg('Checkout failed — please try again');
      setMsgType('error');
    }
    setCheckingOut(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--primary)] mx-auto mb-4"></div>
          <p className="text-gray-600">Loading cart...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-6 md:p-8">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
            ← Back to Dashboard
          </Link>

          <div className="mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">Your Cart</h1>
            <p className="text-gray-600">Review your items before checking out</p>
          </div>

          {msg && (
            <div
              className={`p-4 rounded-lg mb-6 ${
                msgType === 'success'
                  ? 'bg-green-100 border border-green-300 text-green-800'
                  : 'bg-red-100 border border-red-300 text-red-800'
              }`}
            >
              {msg}
            </div>
          )}

          {items.length === 0 ? (
            <div className="card p-10 text-center">
              <p className="text-5xl mb-3">🛒</p>
              <p className="text-gray-700 font-semibold mb-1">Your cart is feeling light!</p>
              <p className="text-gray-500 text-sm mb-4">Add something to get started.</p>
              <Link href="/accounts" className="btn-primary inline-block">
                Browse Accounts
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-4 mb-6">
                {items.map((item, idx) => (
                  <div key={`${item.type}-${item.productId}-${item.link || idx}`} className="card p-4 flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                          item.type === 'smm' ? 'bg-purple-50 text-purple-700' : 'bg-primary-50 text-[var(--primary)]'
                        }`}>
                          {item.type === 'smm' ? 'SMM' : item.category || 'Account'}
                        </span>
                      </div>
                      <h3 className="font-bold text-gray-800">{item.name}</h3>
                      {item.type === 'smm' ? (
                        <>
                          <p className="text-sm text-gray-600 truncate max-w-xs">🔗 {item.link}</p>
                          <p className="text-sm text-gray-600">{item.quantity.toLocaleString()} units</p>
                        </>
                      ) : (
                        <p className="text-sm text-gray-600">
                          ₦{item.unitPrice.toLocaleString()} × {item.quantity}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-4 flex-shrink-0">
                      <p className="font-bold text-[var(--primary)]">
                        ₦{itemCost(item).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                      <button
                        onClick={() => removeItem(item)}
                        className="text-sm text-gray-400 hover:text-red-600 transition-colors"
                        aria-label={`Remove ${item.name}`}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="card p-6 mb-24 md:mb-0">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-gray-600 text-sm">Total</p>
                    <p className="text-2xl font-bold text-gray-800">
                      ₦{total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  {/* Desktop checkout stays inline in the card - only mobile
                      gets the sticky thumb-reachable bar below, since on a
                      wide screen this button is already easy to reach. */}
                  <button
                    onClick={handleCheckout}
                    disabled={checkingOut}
                    className="hidden md:inline-flex btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {checkingOut ? 'Processing...' : 'Checkout'}
                  </button>
                </div>

                <a
                  href="/refund-policy"
                  className="flex items-center gap-2 text-xs text-gray-600 bg-gray-50 rounded-lg p-3 mb-4 hover:bg-gray-100 transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-[var(--primary)] stroke-2 flex-shrink-0" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  <span>Failed delivery is auto-refunded to your wallet - see our Refund Policy</span>
                </a>

                <div>
                  <label htmlFor="cart-coupon" className="block text-sm font-semibold text-gray-700 mb-1">Coupon Code</label>
                  <input
                    id="cart-coupon"
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Enter coupon code"
                    className="input-field"
                  />
                  {couponResult && (
                    <p className="text-xs text-green-700 mt-1">
                      Coupon {couponResult.code} applied - discount credited to your wallet
                    </p>
                  )}
                </div>
              </div>

              {/* Mobile-only sticky checkout bar, positioned above the
                  BottomNav so the primary action always sits within thumb
                  reach without needing to scroll down a long cart. */}
              <div className="md:hidden fixed bottom-[64px] left-0 right-0 z-40 bg-white border-t border-gray-200 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(0,0,0,0.08)]">
                <button
                  onClick={handleCheckout}
                  disabled={checkingOut}
                  className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>{checkingOut ? 'Processing...' : 'Checkout'}</span>
                  <span className="font-normal opacity-90">
                    · ₦{total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                </button>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
