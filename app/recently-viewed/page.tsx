'use client';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import { useRecentlyViewed } from '@/lib/recentlyViewedContext';

// Where each viewed item type actually lives, so "View" can link straight
// back to the right product - same mapping as the wishlist page.
function hrefFor(item: { productId: string; type: string }) {
  if (item.type === 'account') return `/accounts/${item.productId}`;
  if (item.type === 'catalog') return `/catalog`;
  return `/smm`;
}

export default function RecentlyViewedPage() {
  const { items, clear } = useRecentlyViewed();

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-6 md:p-8">
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
            ← Back to Dashboard
          </Link>

          <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">Recently Viewed</h1>
              <p className="text-gray-600">Products you've looked at recently, saved on this device</p>
            </div>
            {items.length > 0 && (
              <button
                onClick={clear}
                className="text-sm text-gray-500 hover:text-red-600 transition-colors underline"
              >
                Clear history
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="card p-10 text-center">
              <p className="text-4xl mb-3">🕒</p>
              <p className="text-gray-600 mb-4">Nothing viewed yet - browse a product and it'll show up here.</p>
              <Link href="/accounts" className="btn-primary inline-block">
                Browse Accounts
              </Link>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {items.map((item) => (
                <Link
                  key={`${item.type}-${item.productId}`}
                  href={hrefFor(item)}
                  className="card p-6 block hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    {item.category && (
                      <span className="inline-block text-xs font-semibold text-[var(--primary)] bg-primary-50 px-2 py-1 rounded-full">
                        {item.category}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-gray-800 mb-2 break-words">{item.name}</h3>
                  {item.price !== undefined && (
                    <p className="text-2xl font-bold text-[var(--primary)] mb-2">
                      ₦{item.price.toLocaleString()}
                    </p>
                  )}
                  <p className="text-xs text-gray-400">
                    Viewed {new Date(item.viewedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
