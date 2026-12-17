'use client';
import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import Breadcrumbs from '@/components/Breadcrumbs';
import WishlistButton from '@/components/WishlistButton';
import ViewToggle from '@/components/ViewToggle';
import { useViewMode } from '@/lib/useViewMode';
import { useCurrency } from '@/lib/currencyContext';
import ProductCard from '@/components/ProductCard';
import NotifyMeButton from '@/components/NotifyMeButton';

import { iconFor } from '@/lib/categoryIcons';
import { isMainStoreHost } from '@/lib/mainStoreHost';

export default function AccountsPage() {
  const { format } = useCurrency();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Top-level nav state: which main category (e.g. "Facebook") is open.
  // null = show the category grid (the home view).
  const [activeMainCategory, setActiveMainCategory] = useState<string | null>(null);
  // Within a main category, which subcategory pill is selected. 'All' = show all.
  const [activeSubcategory, setActiveSubcategory] = useState('All');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useViewMode('accounts');

  // Deep links from the home page: /accounts?category=Facebook or ?q=gmail
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const c = p.get('category');
    const q = p.get('q');
    if (c) setActiveMainCategory(c);
    if (q) setSearch(q);
  }, []);

  useEffect(() => {
    const fetchProducts = async () => {
      // Main store: everyone sees the same prices, so fetch anonymously and
      // get the CDN-cached list. Child panels send the login for their prices.
      const token = isMainStoreHost() ? null : localStorage.getItem('token');
      const authHeaders = token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
      try {
        // Two sources only now: HStora logs and your own curated Catalog
        // stock. The third source this page used to merge in (an
        // outsourced accounts provider) was removed entirely - that
        // supplier is gone, not just hidden, so there's no fetch call to
        // it here at all. Everything below (category grouping,
        // subcategory filters, search) already works generically on
        // whatever's in this array, so dropping a source is just one
        // less thing in this Promise.all.
        // The HStora list occasionally fails on the first try (provider timeout);
        // retry once automatically instead of making the user refresh.
        const fetchLogs = async () => {
          const r = await fetch('/api/logs/products', authHeaders);
          if (r.ok) return r;
          await new Promise((res) => setTimeout(res, 1000));
          return fetch('/api/logs/products', authHeaders);
        };
        const [logsRes, catalogRes] = await Promise.all([
          fetchLogs(),
          fetch('/api/catalog/products', authHeaders),
        ]);
        const [logsData, catalogData] = await Promise.all([logsRes.json(), catalogRes.json()]);
        const catalogMapped = catalogData.success && Array.isArray(catalogData.products)
          ? catalogData.products
              .filter((p: any) => p.productType !== 'physical')
              .map((p: any) => ({
                id: p.id,
                name: p.name,
                category: p.category || 'Other',
                mainCategory: p.category || 'Other',
                price: p.price,
                stock: p.stock,
                instructions: p.instructions || null,
                video: null,
                source: 'local',
              }))
          : [];
        const merged = [
          ...(logsData.success && Array.isArray(logsData.products) ? logsData.products : []),
          ...catalogMapped,
        ];
        setProducts(merged);
      } catch (error) {
        console.error('Failed to fetch products:', error);
      }
      setLoading(false);
    };
    fetchProducts();
  }, []);

  // Main categories, each with an item count - this is the "home" grid,
  // replacing the old wall-of-pills with accszone-style category tiles.
  const mainCategories = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      const key = p.mainCategory || p.category || 'Other';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [products]);

  // Subcategory pills shown once a main category is opened.
  const subcategories = useMemo(() => {
    if (!activeMainCategory) return [];
    const set = new Set<string>();
    products
      .filter((p) => (p.mainCategory || p.category || 'Other') === activeMainCategory)
      .forEach((p) => set.add(p.category || 'Other'));
    return ['All', ...Array.from(set).sort()];
  }, [products, activeMainCategory]);

  // Search bypasses category navigation entirely and matches by title,
  // same as the persistent search bar on accszone.com.
  const searchResults = useMemo(() => {
    if (!search.trim()) return null;
    const q = search.trim().toLowerCase();
    return products.filter((p) => (p.name || p.title || '').toLowerCase().includes(q));
  }, [products, search]);

  const visibleProducts = useMemo(() => {
    let list: any[];
    if (searchResults !== null) {
      list = searchResults;
    } else if (activeMainCategory) {
      list = products.filter((p) => (p.mainCategory || p.category || 'Other') === activeMainCategory);
      if (activeSubcategory !== 'All') {
        list = list.filter((p) => (p.category || 'Other') === activeSubcategory);
      }
    } else {
      list = [];
    }
    if (inStockOnly) {
      list = list.filter((p) => p.stock === null || p.stock === undefined || p.stock > 0);
    }
    return list;
  }, [products, activeMainCategory, activeSubcategory, inStockOnly, searchResults]);

  const openCategory = (name: string) => {
    setActiveMainCategory(name);
    setActiveSubcategory('All');
  };

  // Groups products by their main category with a short preview list per
  // section - matches the "section header + a few items + View All"
  // layout, replacing the old click-to-drill-in tile grid. Sorted by
  // listing count, same order the old tile grid used.
  const productsByCategory = useMemo(() => {
    const groups = new Map<string, any[]>();
    products.forEach((p) => {
      const key = p.mainCategory || p.category || 'Other';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(p);
    });
    return mainCategories.map((cat) => ({
      name: cat.name,
      count: cat.count,
      preview: (groups.get(cat.name) || []).slice(0, 4),
    }));
  }, [products, mainCategories]);

  const goHome = () => {
    setActiveMainCategory(null);
    setActiveSubcategory('All');
    setSearch('');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
          <Sidebar />
          <main className="flex-1 p-6 md:p-8" aria-busy="true">
            <div className="h-9 w-48 rounded-lg card animate-pulse mb-6" />
            <div className="h-11 w-full md:max-w-md rounded-xl card animate-pulse mb-6" />
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-40 rounded-xl card animate-pulse" />
              ))}
            </div>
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
          <Breadcrumbs items={[{ label: 'Buy Accounts' }]} />
          <div className="mb-6">
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">Buy Accounts</h1>
            <p className="text-gray-600">Premium verified accounts for all platforms</p>
          </div>

          {/* Persistent search - works regardless of which category is open */}
          <div className="mb-6">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search for accounts, services..."
              className="input-field w-full md:max-w-md rounded-xl"
            />
          </div>

          {/* Breadcrumb - only shown once inside a category (and search is empty) */}
          {!search.trim() && activeMainCategory && (
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
              <button onClick={goHome} className="hover:text-[var(--primary)] font-semibold">
                Home
              </button>
              <span>›</span>
              <span className="text-gray-700 font-semibold">{activeMainCategory}</span>
            </div>
          )}

          {search.trim() && (
            <p className="text-sm text-gray-500 mb-4">
              {searchResults?.length || 0} result{searchResults?.length === 1 ? '' : 's'} for "{search}"
            </p>
          )}

          {/* HOME VIEW: platform sections with a preview + "View All", replaces the old click-to-drill-in tile grid */}
          {!search.trim() && !activeMainCategory && (
            <>
              {productsByCategory.length === 0 ? (
                <p className="text-gray-600 mb-8">No products available right now.</p>
              ) : (
                <div className="space-y-6 mb-8">
                  {productsByCategory.map((group) => (
                    <div key={group.name} className="card overflow-hidden p-0">
                      <div className="bg-[var(--primary)] px-5 py-3 flex items-center justify-between">
                        <h3 className="font-bold text-white flex items-center gap-2">
                          <span>{iconFor(group.name)}</span> {group.name}
                        </h3>
                        <span className="text-xs text-white/80">{group.count.toLocaleString()} listing{group.count === 1 ? '' : 's'}</span>
                      </div>
                      <div className="p-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {group.preview.map((product: any) => (
                          <ProductCard
                            key={product.id}
                            href={`/accounts/${product.id}`}
                            name={product.name || product.title}
                            priceText={format(parseFloat(product.price || '0'))}
                            stock={product.stock}
                            inHouse={product.source === 'local'}
                            soldOutAction={<NotifyMeButton productId={String(product.id)} />}
                          />
                        ))}
                      </div>
                      {group.count > group.preview.length && (
                        <button
                          onClick={() => openCategory(group.name)}
                          className="w-full py-3 bg-gray-50 hover:bg-gray-100 text-sm font-semibold text-[var(--primary)] transition-colors"
                        >
                          View All Products
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* CATEGORY / SEARCH VIEW: subcategory pills (category view only) + product grid */}
          {(search.trim() || activeMainCategory) && (
            <>
              {!search.trim() && subcategories.length > 1 && (
                <div className="sticky top-16 z-30 bg-gray-50 -mx-6 px-6 md:-mx-8 md:px-8 py-3 flex flex-wrap gap-2">
                  {subcategories.map((sub) => (
                    <button
                      key={sub}
                      onClick={() => setActiveSubcategory(sub)}
                      className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
                        activeSubcategory === sub
                          ? 'bg-[var(--primary)] text-white'
                          : 'bg-white text-gray-600 border border-gray-300 hover:border-[var(--primary)]'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 mb-6">
                <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="w-4 h-4 accent-[var(--primary)]"
                  />
                  Show only in-stock products
                </label>
                {(activeSubcategory !== 'All' || inStockOnly) && (
                  <button
                    onClick={() => {
                      setActiveSubcategory('All');
                      setInStockOnly(false);
                    }}
                    className="text-sm font-semibold text-gray-500 hover:text-[var(--primary)] transition-colors"
                  >
                    Clear Filters
                  </button>
                )}
                <div className="ml-auto">
                  <ViewToggle mode={viewMode} onChange={setViewMode} />
                </div>
              </div>

              {visibleProducts.length === 0 ? (
                <p className="text-gray-600 mb-8">No products match the selected filters.</p>
              ) : viewMode === 'list' ? (
                <div className="space-y-3 mb-8">
                  {visibleProducts.map((product) => (
                    <Link
                      key={product.id}
                      href={`/accounts/${product.id}`}
                      className={`card p-4 flex items-center gap-4 transition-all border-2 border-transparent hover:border-[var(--primary)] ${
                        product.stock === 0 ? 'opacity-60' : ''
                      }`}
                    >
                      <span className="text-2xl shrink-0">{iconFor(product.category || product.mainCategory || '')}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          {product.category && (
                            <span className="inline-block text-xs font-semibold text-[var(--primary)] bg-primary-50 px-2 py-0.5 rounded-full">
                              {product.category}
                            </span>
                          )}
                          {product.source === 'local' && (
                            <span className="inline-block text-xs font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                              IN HOUSE
                            </span>
                          )}
                        </div>
                        <h3 className="font-bold text-gray-800 truncate">{product.name || product.title}</h3>
                        {product.stock === 0 ? (
                          <p className="text-xs font-semibold text-red-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                            Out of Stock
                            <NotifyMeButton productId={String(product.id)} variant="inline" />
                          </p>
                        ) : product.stock !== null && product.stock !== undefined ? (
                          <p className="text-xs text-gray-500">{product.stock.toLocaleString()} available</p>
                        ) : (
                          <p className="text-xs text-gray-400">Stock unknown</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <p className="text-lg font-bold text-[var(--primary)] whitespace-nowrap">
                          {format(parseFloat(product.price || '0'))}
                        </p>
                        <WishlistButton
                          productId={product.id}
                          type="account"
                          name={product.name || product.title}
                          category={product.category}
                          price={parseFloat(product.price || '0')}
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
                  {visibleProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      href={`/accounts/${product.id}`}
                      name={product.name || product.title}
                      priceText={format(parseFloat(product.price || '0'))}
                      stock={product.stock}
                      icon={iconFor(product.category || product.mainCategory || '')}
                      badge={product.category}
                      inHouse={product.source === 'local'}
                      soldOutAction={<NotifyMeButton productId={String(product.id)} />}
                      topRight={
                        <WishlistButton
                          productId={product.id}
                          type="account"
                          name={product.name || product.title}
                          category={product.category}
                          price={parseFloat(product.price || '0')}
                        />
                      }
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
