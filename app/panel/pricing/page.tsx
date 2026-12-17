'use client';
import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

interface Item {
  itemId: string;
  productName: string;
  category?: string;
  defaultPrice: number;
  yourFinalPrice: number | null;
}

export default function PanelPricingPage() {
  const [tab, setTab] = useState<'catalog' | 'hstora'>('catalog');
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'onlySet' | 'hideSet'>('all');

  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [priceInput, setPriceInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
  };

  useEffect(() => {
    fetchItems();
  }, [tab]);

  const fetchItems = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch(`/api/panel/pricing/${tab}`, authHeaders());
      const data = await res.json();
      if (data.success) {
        setItems(data.items);
      } else {
        setLoadError(data.error || 'Failed to load items');
      }
    } catch (err: any) {
      setLoadError('Network error: ' + err.message);
    }
    setLoading(false);
  };

  const openEditor = (item: Item) => {
    setEditingItem(item);
    setPriceInput(item.yourFinalPrice ? String(item.yourFinalPrice) : '');
    setSaveError('');
  };

  const closeEditor = () => {
    setEditingItem(null);
    setPriceInput('');
    setSaveError('');
  };

  const handleSave = async () => {
    if (!editingItem) return;
    setSaving(true);
    setSaveError('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/panel/pricing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          itemType: tab,
          itemId: editingItem.itemId,
          productName: editingItem.productName,
          finalPrice: priceInput.trim() || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setItems((prev) =>
          prev.map((i) => (i.itemId === editingItem.itemId ? { ...i, yourFinalPrice: data.finalPrice } : i))
        );
        closeEditor();
      } else {
        setSaveError(data.error || 'Failed to save price');
      }
    } catch (err: any) {
      setSaveError('Network error: ' + err.message);
    }
    setSaving(false);
  };

  const filtered = useMemo(() => {
    let list = items;
    if (priceFilter === 'onlySet') list = list.filter((i) => i.yourFinalPrice !== null);
    if (priceFilter === 'hideSet') list = list.filter((i) => i.yourFinalPrice === null);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((i) => i.productName.toLowerCase().includes(q));
    }
    return list;
  }, [items, search, priceFilter]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 p-6 md:p-8">
          <Link href="/panel" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
            ← Back to Panel
          </Link>
          <div className="mb-6">
            <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">Your Own Pricing</h1>
            <p className="text-gray-600">
              Set your own final price on specific items - this is exactly what your customers pay,
              nothing added on top. Leave an item alone and it just uses your normal panel markup instead.
            </p>
          </div>

          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setTab('catalog')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'catalog' ? 'bg-[var(--primary)] text-white' : 'bg-gray-100 text-gray-600'}`}
            >
              Catalog
            </button>
            <button
              onClick={() => setTab('hstora')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'hstora' ? 'bg-[var(--primary)] text-white' : 'bg-gray-100 text-gray-600'}`}
            >
              Logs (HStora)
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name..."
              className="input-field flex-1"
            />
            <div className="flex rounded-lg border border-gray-200 overflow-hidden whitespace-nowrap">
              {([
                { key: 'all', label: 'All' },
                { key: 'onlySet', label: 'Only priced' },
                { key: 'hideSet', label: 'Hide priced' },
              ] as const).map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setPriceFilter(opt.key)}
                  className={`px-3 py-2 text-xs font-semibold transition-colors ${
                    priceFilter === opt.key ? 'bg-[var(--primary)] text-white' : 'bg-white text-gray-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="text-gray-500">Loading...</p>
          ) : loadError ? (
            <div>
              <p className="text-gray-600 mb-3">{loadError}</p>
              <button onClick={fetchItems} className="text-sm font-semibold text-[var(--primary)] hover:underline">
                Try again
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-gray-500">No items match.</p>
          ) : (
            <div className="space-y-2">
              {filtered.map((item) => (
                <div key={item.itemId} className="card p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-800 truncate">{item.productName}</p>
                    <p className="text-xs text-gray-400">
                      Your normal price: ₦{item.defaultPrice.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      {item.yourFinalPrice !== null && (
                        <span className="text-pink-600 font-semibold"> · Your set price: ₦{item.yourFinalPrice.toLocaleString()}</span>
                      )}
                    </p>
                  </div>
                  <button
                    onClick={() => openEditor(item)}
                    className="px-3 py-1.5 bg-pink-500/20 border border-pink-300/30 rounded text-pink-600 text-xs font-mono hover:bg-pink-500/30 whitespace-nowrap"
                  >
                    {item.yourFinalPrice !== null ? 'EDIT PRICE' : 'SET PRICE'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {editingItem && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-2xl p-6 max-w-md w-full">
                <h3 className="text-lg font-bold text-gray-800 mb-1">{editingItem.productName}</h3>
                <p className="text-xs text-gray-500 mb-4">
                  Your normal price for this item: ₦{editingItem.defaultPrice.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </p>

                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Your final price (NGN) - this is exactly what the customer pays
                </label>
                <input
                  type="number"
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  placeholder="Leave blank to use your normal panel markup instead"
                  className="input-field mb-4"
                  min={0}
                  autoFocus
                />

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
        </main>
      </div>
    </div>
  );
}
