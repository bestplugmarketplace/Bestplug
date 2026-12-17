'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { useWishlist } from '@/lib/wishlistContext';

// Where each saved item type actually lives, so "View" can link straight
// back to the right product.
function hrefFor(item: { productId: string; type: string }) {
  if (item.type === 'account') return `/accounts/${item.productId}`;
  if (item.type === 'catalog') return `/catalog`;
  return `/smm`;
}

export default function WishlistPage() {
  const router = useRouter();
  const { items, loading, toggle } = useWishlist();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) router.push('/login');
  }, [router]);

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
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">My Wishlist</h1>
            <p className="text-gray-600">Accounts and services you've saved for later</p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--primary)]"></div>
            </div>
          ) : items.length === 0 ? (
            <div className="card p-10 text-center">
              <p className="text-4xl mb-3">🤍</p>
              <p className="text-gray-600 mb-4">Nothing saved yet - tap the heart on any product to add it here.</p>
              <Link href="/accounts" className="btn-primary inline-block">
                Browse Accounts
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((item) => (
                <div key={`${item.type}-${item.productId}`} className="card p-6 relative">
                  <button
                    onClick={() => toggle(item)}
                    aria-label="Remove from wishlist"
                    className="absolute top-4 right-4 w-8 h-8 rounded-full bg-red-50 flex items-center justify-center hover:scale-110 transition-all"
                  >
                    <span className="text-lg">❤️</span>
                  </button>
                  <div className="flex items-center gap-2 mb-2 flex-wrap pr-10">
                    {item.category && (
                      <span className="inline-block text-xs font-semibold text-[var(--primary)] bg-primary-50 px-2 py-1 rounded-full">
                        {item.category}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-gray-800 mb-2 break-words">{item.name}</h3>
                  {item.price !== undefined && (
                    <p className="text-2xl font-bold text-[var(--primary)] mb-4">
                      ₦{item.price.toLocaleString()}
                      <span className="text-xs font-normal text-gray-400 ml-1">at time of saving</span>
                    </p>
                  )}
                  <Link href={hrefFor(item)} className="btn-primary w-full text-center block">
                    View
                  </Link>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
