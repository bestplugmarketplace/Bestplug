'use client';
import { useState, useEffect, useMemo } from 'react';

interface Product {
  hstoraProductId: string;
  name: string;
  category: string;
  realBasePrice: number;
  customBasePrice: number | null;
}

// Illustrative only - actual panel owners each have their own markup %,
// this is just a representative example so the preview means something
// without having to pick one specific real panel owner.
const EXAMPLE_PANEL_MARKUP_PERCENT = 15;

export default function AdminHstoraPricingPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [adminMarkupPercent, setAdminMarkupPercent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [overrideFilter, setOverrideFilter] = useState<'all' | 'onlyOverridden' | 'hideOverridden'>('all');

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [priceInput, setPriceInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch('/api/admin/hstora-pricing', authHeaders());
      const data = await res.json();
      if (data.success) {
        setProducts(data.products);
        setAdminMarkupPercent(data.adminMarkupPercent || 0);
      } else {
        setLoadError(data.error || 'Failed to load products');
      }
    } catch (err: any) {
      setLoadError('Network error: ' + err.message);
    }
    setLoading(false);
  };

  const openEditor = (product: Product) => {
    setEditingProduct(product);
    setPriceInput(product.customBasePrice ? String(product.customBasePrice) : '');
    setSaveError('');
  };

  const closeEditor = () => {
    setEditingProduct(null);
    setPriceInput('');
    setSaveError('');
  };

  // What a customer actually pays, given a typed base price - this is
  // the whole point of the preview, so nobody has to do this math by
  // hand while deciding what number to type. Applies the same floor as
  // the backend: a typed price below HStora's real current price never
  // actually gets used, the real price wins instead.
  const previewFor = (basePrice: number, realBasePrice: number) => {
    const effectiveBase = Math.max(basePrice, realBasePrice);
    const regular = effectiveBase * (1 + adminMarkupPercent / 100);
    const panel = regular * (1 + EXAMPLE_PANEL_MARKUP_PERCENT / 100);
    return { regular, panel, effectiveBase, floored: basePrice < realBasePrice };
  };

  const typedPrice = parseFloat(priceInput);
  const hasValidTypedPrice = !isNaN(typedPrice) && typedPrice > 0;
  const preview = hasValidTypedPrice && editingProduct ? previewFor(typedPrice, editingProduct.realBasePrice) : null;

  const handleSave = async () => {
    if (!editingProduct) return;
    setSaving(true);
    setSaveError('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/admin/hstora-pricing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          hstoraProductId: editingProduct.hstoraProductId,
          productName: editingProduct.name,
          customBasePrice: priceInput.trim() || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setProducts((prev) =>
          prev.map((p) => (p.hstoraProductId === editingProduct.hstoraProductId ? { ...p, customBasePrice: data.customBasePrice } : p))
        );
        closeEditor();
      } else {
        setSaveError(data.error || 'Failed to update price');
      }
    } catch (err: any) {
      setSaveError('Network error: ' + err.message);
    }
    setSaving(false);
  };

  const filtered = useMemo(() => {
    let list = products;
    if (overrideFilter === 'onlyOverridden') list = list.filter((p) => p.customBasePrice !== null);
    if (overrideFilter === 'hideOverridden') list = list.filter((p) => p.customBasePrice === null);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
    }
    return list;
  }, [products, search, overrideFilter]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-1">HStora Pricing</h1>
      <p className="text-gray-500 text-sm mb-6">
        Give a specific HStora product its own base price - your admin markup and any panel markup still
        apply on top, same as a regular listing. The preview below shows exactly what a customer would
        actually pay, so there's no mental math involved.
      </p>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or category..."
          className="input-field flex-1"
        />
        <div className="flex rounded-lg border border-gray-200 overflow-hidden whitespace-nowrap">
          {([
            { key: 'all', label: 'All' },
            { key: 'onlyOverridden', label: 'Only overridden' },
            { key: 'hideOverridden', label: 'Hide overridden' },
          ] as const).map((opt) => (
            <button
              key={opt.key}
              onClick={() => setOverrideFilter(opt.key)}
              className={`px-3 py-2 text-xs font-semibold transition-colors ${
                overrideFilter === opt.key ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-600'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-gray-500">Loading products from HStora...</p>
      ) : loadError ? (
        <div>
          <p className="text-gray-600 mb-3">{loadError}</p>
          <button onClick={fetchProducts} className="text-sm font-semibold text-[var(--primary)] hover:underline">
            Try again
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-gray-500">No products match.</p>
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => (
            <div key={p.hstoraProductId} className="card p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-gray-800 truncate">{p.name}</p>
                <p className="text-xs text-gray-400">
                  {p.category} · Real base price: ₦{p.realBasePrice.toLocaleString()}
                  {p.customBasePrice !== null && (
                    <span className="text-pink-600 font-semibold"> · Overridden: ₦{p.customBasePrice.toLocaleString()}</span>
                  )}
                </p>
              </div>
              <button
                onClick={() => openEditor(p)}
                className="px-3 py-1.5 bg-pink-500/20 border border-pink-300/30 rounded text-pink-600 text-xs font-mono hover:bg-pink-500/30 whitespace-nowrap"
              >
                {p.customBasePrice !== null ? 'EDIT PRICE' : 'SET PRICE'}
              </button>
            </div>
          ))}
        </div>
      )}

      {editingProduct && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full">
            <h3 className="text-lg font-bold text-gray-800 mb-1">{editingProduct.name}</h3>
            <p className="text-xs text-gray-500 mb-4">
              HStora's real current base price: ₦{editingProduct.realBasePrice.toLocaleString()}
            </p>

            <label className="block text-sm font-semibold text-gray-700 mb-2">Base price override (NGN)</label>
            <input
              type="number"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              placeholder="Leave blank to remove the override"
              className="input-field mb-4"
              min={0}
              autoFocus
            />

            <div className="bg-gray-50 rounded-lg p-4 mb-4">
              <p className="text-xs font-semibold text-gray-500 mb-2">A customer would actually pay:</p>
              {preview ? (
                <>
                  {preview.floored && (
                    <p className="text-xs font-semibold text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2">
                      ⚠ Your price is below HStora's real current price (₦{editingProduct.realBasePrice.toLocaleString()}) -
                      the real price will be used instead, so you can never sell below cost.
                    </p>
                  )}
                  <p className="text-sm text-gray-700">
                    Regular customer: <span className="font-bold text-gray-900">₦{preview.regular.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                  </p>
                  <p className="text-sm text-gray-700 mt-1">
                    Panel customer (example, {EXAMPLE_PANEL_MARKUP_PERCENT}% panel markup): <span className="font-bold text-gray-900">₦{preview.panel.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                  </p>
                  <p className="text-xs text-gray-400 mt-2">
                    Real panel owners each have their own markup % - this is just an example at {EXAMPLE_PANEL_MARKUP_PERCENT}%.
                  </p>
                </>
              ) : (
                <p className="text-sm text-gray-400">Type a price above to see the preview.</p>
              )}
            </div>

            {saveError && <p className="text-xs text-red-600 mb-3">{saveError}</p>}

            <div className="flex gap-2">
              <button onClick={closeEditor} className="flex-1 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-semibold">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 btn-primary text-sm disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
