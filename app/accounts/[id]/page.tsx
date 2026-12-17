'use client';
import { useState, useEffect } from 'react';
import ShareButton from '@/components/ShareButton';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import NotifyMeButton from '@/components/NotifyMeButton';
import PriceAlertButton from '@/components/PriceAlertButton';
import ProductRatings from '@/components/ProductRatings';
import { useRecentlyViewed } from '@/lib/recentlyViewedContext';

function isVideoUrl(url: string) {
  return /youtube\.com|youtu\.be|vimeo\.com/.test(url);
}

function toEmbedUrl(url: string) {
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  return url;
}

export default function AccountDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = params?.id as string;

  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [buying, setBuying] = useState(false);
  const [msg, setMsg] = useState('');
  const { addView } = useRecentlyViewed();

  // Only relevant for catalog ("in house") products - lets a customer
  // preview and pick a specific unit before buying, same feature as the
  // /catalog page itself. accszone/hstora items don't have this concept
  // at all, so these stay empty/unused for them.
  const [availableUnits, setAvailableUnits] = useState<{ id: string; previewUrl: string | null }[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  useEffect(() => {
    const fetchProduct = async () => {
      const token = localStorage.getItem('token');
      const authHeaders = token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
      // The ID prefix (buyacc1_ = accounts/BenOTP, buyacc2_ = logs/HStora)
      // already tells us exactly which source this item came from, so
      // there's no need to fetch both and search - same merge as the
      // list page, just resolved by prefix instead of by searching a
      // combined array. An id with NEITHER prefix is your own Catalog
      // stock (a raw Mongo id) - the third source folded into the
      // merged list page.
      const isLogsProduct = productId?.startsWith('buyacc2_') || productId?.startsWith('buyacc3_');
      const isCatalogProduct = !productId?.startsWith('buyacc1_') && !productId?.startsWith('buyacc2_') && !productId?.startsWith('buyacc3_');
      const listEndpoint = isCatalogProduct ? '/api/catalog/products' : isLogsProduct ? '/api/logs/products' : '/api/accounts/products';
      const detailEndpoint = isLogsProduct
        ? `/api/logs/products/${productId}`
        : `/api/accounts/products/${productId}`;
      // Logs products: the detail endpoint has everything, so skip
      // downloading the whole ~4,000-item list just to find one product.
      if (isLogsProduct) {
        try {
          const r = await fetch(detailEndpoint, authHeaders);
          const d = await r.json();
          setProduct(d.success && d.product ? d.product : null);
        } catch (error) {
          console.error('Failed to fetch product:', error);
        }
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(listEndpoint, authHeaders);
        const data = await res.json();
        if (data.success && Array.isArray(data.products)) {
          const found = data.products.find((p: any) => String(p.id) === String(productId));
          setProduct(found || null);
        }
      } catch (error) {
        console.error('Failed to fetch product:', error);
      }
      setLoading(false);

      if (isCatalogProduct) return;

      try {
        const detailRes = await fetch(detailEndpoint, authHeaders);
        const detailData = await detailRes.json();
        if (detailData.success && detailData.product) {
          setProduct((prev: any) => ({ ...(prev || {}), ...detailData.product }));
        }
      } catch (error) {
        console.error('Failed to fetch product detail:', error);
      }
    };
    fetchProduct();
  }, [productId]);
  // Record the view once we actually have a product to show - not on
    // every render, and not while it's still loading (nothing to log yet).
      useEffect(() => {
          if (!product) return;
              addView({
                    productId: product.id,
                          type: 'account',
                                name: product.name || product.title,
                                      category: product.category,
                                            price: parseFloat(product.price || '0'),
                                                });
                                                    // eslint-disable-next-line react-hooks/exhaustive-deps
                                                      }, [product?.id]);

  // Catalog ("in house") products only - fetch which specific units are
  // available to preview and pick from. Detected by the same "no
  // buyacc1_/buyacc2_ prefix" rule used for fetching the product itself.
  useEffect(() => {
    if (!product?.id) return;
    const isCatalog = !String(product.id).startsWith('buyacc1_') && !String(product.id).startsWith('buyacc2_') && !String(product.id).startsWith('buyacc3_');
    if (!isCatalog) return;
    setUnitsLoading(true);
    fetch(`/api/catalog/products/${product.id}/units`)
      .then((res) => res.json())
      .then((data) => setAvailableUnits(data.success ? data.units : []))
      .catch(() => setAvailableUnits([]))
      .finally(() => setUnitsLoading(false));
  }, [product?.id]);

  // product.stock is already a normalized number (or null if unknown) from
  // the products API - checking `!== null && !== undefined` instead of a
  // truthy check is what makes a real 0 (out of stock) distinguishable
  // from "stock unknown", since 0 is falsy in JS.
  const hasStockInfo = product?.stock !== null && product?.stock !== undefined;
  const isCatalogProduct = !!product && !String(product.id).startsWith('buyacc1_') && !String(product.id).startsWith('buyacc2_') && !String(product.id).startsWith('buyacc3_');
  const outOfStock = hasStockInfo && product.stock === 0;
  const maxQty = hasStockInfo ? product.stock : undefined;
  const unitPrice = product ? parseFloat(product.price || '0') : 0;
  const totalPrice = unitPrice * quantity;

  const [addingToCart, setAddingToCart] = useState(false);
  const [cartMsg, setCartMsg] = useState('');

  const handleAddToCart = async () => {
    if (!product) return;
    if (String(product.id).startsWith('buyacc3_')) {
      setCartMsg('Logs V2 items are bought directly - use the Buy button instead of the cart.');
      return;
    }
    setAddingToCart(true);
    setCartMsg('');

    const token = localStorage.getItem('token');
    if (!token) {
      setCartMsg('Please login to add to cart');
      setAddingToCart(false);
      return;
    }

    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId: product.id,
          name: product.name || product.title,
          category: product.category,
          unitPrice,
          quantity,
        }),
      });
      const data = await res.json();
      setCartMsg(data.success ? 'Added to cart!' : data.error || 'Failed to add to cart');
    } catch (error: any) {
      setCartMsg('Network error: ' + error.message);
    }
    setAddingToCart(false);
  };

  const handleBuy = async () => {
    if (!product) return;
    setBuying(true);
    setMsg('');

    const token = localStorage.getItem('token');
    if (!token) {
      setMsg('Please login to purchase');
      setBuying(false);
      return;
    }

    try {
      const isCatalogProduct = !String(product.id).startsWith('buyacc1_') && !String(product.id).startsWith('buyacc2_') && !String(product.id).startsWith('buyacc3_');
      const buyEndpoint = isCatalogProduct ? '/api/catalog/buy' : (String(product.id).startsWith('buyacc2_') || String(product.id).startsWith('buyacc3_')) ? '/api/logs/buy' : '/api/accounts/buy';
      const buyBody = isCatalogProduct
        ? { productId: product.id, itemId: selectedUnitId || undefined }
        : { productId: product.id, amount: quantity };
      const res = await fetch(buyEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(buyBody)
      });
      const data = await res.json();

      if (data.success) {
         router.push(`/orders?highlight=${data.orderId}`);
      } else {
        setMsg(data.error || 'Purchase failed');
      }
    } catch (error: any) {
      setMsg('Network error: ' + error.message);
    }
    setBuying(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
          <Sidebar />
          <main className="flex-1 p-6 md:p-8">
            <p className="text-gray-600 mb-4">Loading...</p>
          </main>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
          <Sidebar />
          <main className="flex-1 p-6 md:p-8">
            <p className="text-gray-600 mb-4">Product not found.</p>
            <Link href="/accounts" className="text-[var(--primary)] font-semibold">← Back to Buy Accounts</Link>
          </main>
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
          <Link href="/accounts" className="text-sm text-gray-500 hover:text-[var(--primary)] mb-4 inline-block">
            ← Back to Buy Accounts
          </Link>

          <div className="mb-8">
            {product.category && (
              <span className="inline-block text-xs font-semibold text-[var(--primary)] bg-primary-50 px-2 py-1 rounded-full mb-3">
                {product.category}
              </span>
            )}
            {product.instantDelivery === true && (
              <span className="inline-block text-xs font-semibold text-green-700 bg-green-50 px-2 py-1 rounded-full mb-3 ml-2">
                ⚡ Instant Delivery
              </span>
            )}
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2 break-words">
              {product.name || product.title}
            </h1>
            {outOfStock ? (
              <p className="text-red-600 font-semibold">Out of Stock</p>
            ) : hasStockInfo ? (
              <p className={product.stock > 0 && product.stock <= 10 ? "text-green-600 font-semibold" : "text-gray-600"}>{product.stock > 0 && product.stock <= 10 ? `🔥 Only ${product.stock} left - order soon` : `${product.stock.toLocaleString()} available`}</p>
            ) : (
              <p className="text-gray-400">Stock unknown</p>
            )}
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-6">
              {product.instructions && (
                <div className="card p-6">
                  <h2 className="text-lg font-bold text-gray-800 mb-3">How to Login & Use This Account</h2>
                  <p className="text-gray-700 whitespace-pre-line">{product.instructions}</p>
                </div>
              )}

              {product.video && (
                <div className="card p-6">
                  <h2 className="text-lg font-bold text-gray-800 mb-3">Video Tutorial</h2>
                  {isVideoUrl(product.video) ? (
                    <div className="aspect-video">
                      <iframe
                        src={toEmbedUrl(product.video)}
                        className="w-full h-full rounded-lg"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <a href={product.video} target="_blank" rel="noopener noreferrer" className="text-[var(--primary)] font-semibold underline">
                      Watch Tutorial
                    </a>
                  )}
                </div>
              )}

              {!product.instructions && !product.video && (
                <div className="card p-6 text-gray-500 text-sm">
                  No additional instructions provided for this product.
                </div>
              )}
              <ProductRatings productId={String(product.id)} />
            </div>

            <div className="card p-6 h-fit">
              <p className="text-sm text-gray-600 mb-1">Price per unit</p>
              <p className="text-2xl font-bold text-[var(--primary)] mb-4">₦{unitPrice.toLocaleString()}</p>

              <label className="block text-sm font-semibold text-gray-700 mb-2">Quantity</label>
              <input
                type="number"
                value={quantity}
                onChange={(e) => {
                  let val = parseInt(e.target.value) || 1;
                  if (val < 1) val = 1;
                  if (maxQty && val > maxQty) val = maxQty;
                  setQuantity(val);
                }}
                min={1}
                max={maxQty}
                className="input-field mb-4"
              />

              <div className="border-t border-gray-200 pt-4 mb-4">
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>Total</span>
                  <span className="text-xl font-bold text-gray-800">₦{totalPrice.toLocaleString()}</span>
                </div>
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

              {(() => {
                if (!isCatalogProduct) return null;
                return (
                  <div className="mb-4">
                    <p className="text-sm font-semibold text-gray-700 mb-2">
                      {availableUnits.some((u) => u.previewUrl)
                        ? 'Pick which one you want - tap View to preview first.'
                        : unitsLoading
                          ? 'Checking available units...'
                          : 'This listing doesn\'t have individual previews set up.'}
                    </p>
                    {availableUnits.length > 0 && (
                      <div className="space-y-2">
                        {availableUnits.map((unit, i) => (
                          <label
                            key={unit.id}
                            className={`flex items-center justify-between gap-3 p-3 rounded-lg border-2 cursor-pointer transition-colors ${
                              selectedUnitId === unit.id ? 'border-[var(--primary)] bg-primary-50' : 'border-gray-200'
                            }`}
                          >
                            <span className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="unit"
                                checked={selectedUnitId === unit.id}
                                onChange={() => setSelectedUnitId(unit.id)}
                              />
                              <span className="text-sm font-medium text-gray-700">Unit #{i + 1}</span>
                            </span>
                            {unit.previewUrl && (
                              <a
                                href={unit.previewUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-xs font-semibold text-[var(--primary)] hover:underline shrink-0"
                              >
                                👁 View
                              </a>
                            )}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {String(product.id).startsWith('buyacc2_') && (
                <div className="mb-3">
                  <PriceAlertButton productId={String(product.id)} />
                </div>
              )}

              {outOfStock ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-semibold text-center">
                    This product is currently out of stock
                  </div>
                  <NotifyMeButton productId={String(product.id)} />
                </div>
              ) : (
                <>
                  <div className="hidden md:flex gap-3">
                    {!isCatalogProduct && (
                      <button
                        onClick={handleAddToCart}
                        disabled={addingToCart}
                        className="btn-secondary flex-1 disabled:opacity-50"
                      >
                        {addingToCart ? 'Adding...' : 'Add to Cart'}
                      </button>
                    )}
                    <ShareButton
                      url={`/accounts/${productId}`}
                      title={product.name}
                      compact
                      className="px-3 shrink-0"
                    />
                    <button
                      onClick={handleBuy}
                      disabled={buying}
                      className="btn-primary flex-1 disabled:opacity-50"
                    >
                      {buying ? 'Processing...' : 'Purchase Now'}
                    </button>
                  </div>

                  {/* Mobile-only sticky action bar, positioned above the
                      BottomNav so the primary actions always sit within
                      thumb reach without needing to scroll down the page. */}
                  <div className="md:hidden fixed bottom-[64px] left-0 right-0 z-40 bg-white border-t border-gray-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(0,0,0,0.08)] flex gap-2">
                    {!isCatalogProduct && (
                      <button
                        onClick={handleAddToCart}
                        disabled={addingToCart}
                        className="btn-secondary flex-1 disabled:opacity-50"
                      >
                        {addingToCart ? 'Adding...' : 'Add to Cart'}
                      </button>
                    )}
                    <ShareButton
                      url={`/accounts/${productId}`}
                      title={product.name}
                      compact
                      className="px-3 shrink-0"
                    />
                    <button
                      onClick={handleBuy}
                      disabled={buying}
                      className="btn-primary flex-1 disabled:opacity-50"
                    >
                      {buying ? 'Processing...' : 'Purchase Now'}
                    </button>
                  </div>
                  <div className="md:hidden h-20" />
                </>
              )}

              {cartMsg && (
                <div className="mt-3 p-3 rounded-lg bg-primary-50 text-[var(--primary)] text-sm font-semibold">
                  {cartMsg}
                </div>
              )}

              {msg && (
                <div className="mt-4 p-3 rounded-lg bg-red-100 text-red-800 text-sm font-semibold">
                  {msg}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
