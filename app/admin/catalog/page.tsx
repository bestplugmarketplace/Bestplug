'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface Product {
  _id: string;
  name: string;
  category: string;
  price: number;
  description?: string;
  instructions?: string;
  imageUrl?: string;
  active: boolean;
  productType: 'digital' | 'physical';
  availableCount: number;
  // null for a physical product - the API deliberately omits a "sold"
  // count for physical items (they'd need a separate Transaction query
  // to compute meaningfully, unlike digital items where it's a free
  // byproduct of the same CatalogItem aggregate).
  soldCount: number | null;
}

// Static example template for the "Download CSV Template" link - two
// columns, product referenced by name (an admin can also use the
// product's Mongo ID, but the name is what's actually visible to them).
const CSV_TEMPLATE = 'product,credentials,previewurl\nAged Gmail Account,user1@gmail.com:pass123,https://i.imgur.com/preview1.png\nAged Gmail Account,user2@gmail.com:pass456,\n';
const CSV_TEMPLATE_URI = `data:text/csv;charset=utf-8,${encodeURIComponent(CSV_TEMPLATE)}`;

export default function AdminCatalogPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [productType, setProductType] = useState<'digital' | 'physical'>('digital');
  const [physicalStock, setPhysicalStock] = useState('');
  const [creating, setCreating] = useState(false);

  const [stockProductId, setStockProductId] = useState<string | null>(null);
  const [stockText, setStockText] = useState('');
  const [addingStock, setAddingStock] = useState(false);

  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkResult, setBulkResult] = useState<{
    totalAdded: number;
    summary: { productId: string; productName: string; added: number }[];
    unmatchedRows: { row: number; product: string }[];
    blankCredentialRows: number;
  } | null>(null);

  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

  // Shared by the product-image upload AND the stock-item document
  // upload below - reads any file as a base64 data URI. For the product
  // image, the result replaces the image state directly. For stock
  // items, the caller appends it as a new line in the credentials
  // textarea instead (each line becomes its own sellable unit).
  const readFileAsDataUri = (file: File, onSuccess: (dataUri: string) => void, isImage: boolean) => {
    if (isImage && !file.type.startsWith('image/')) {
      setError('Please select an image file.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('File is too large - please use one under 5MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onSuccess(reader.result as string);
    reader.onerror = () => setError('Failed to read the file. Please try again.');
    reader.readAsDataURL(file);
  };

  const authHeaders = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchProducts = async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }
    try {
      const res = await fetch('/api/admin/catalog/products', { headers: authHeaders() });
      const data = await res.json();
      if (data.success) {
        setProducts(data.products);
      } else if (res.status === 401) {
        router.push('/login');
      }
    } catch {
      // leave products as-is
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (productType === 'physical' && !imageUrl) {
      return setError('A product photo is required for physical items.');
    }
    if (productType === 'physical' && (!physicalStock.trim() || parseInt(physicalStock, 10) < 0)) {
      return setError('Please enter a valid stock quantity.');
    }
    setCreating(true);
    try {
      const res = await fetch('/api/admin/catalog/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ name, category, price, description, instructions, imageUrl, productType, physicalStock }),
      });
      const data = await res.json();
      if (data.success) {
        setName('');
        setCategory('');
        setPrice('');
        setDescription('');
        setInstructions('');
        setImageUrl(null);
        setPhysicalStock('');
        fetchProducts();
      } else {
        setError(data.error || 'Failed to create product');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    }
    setCreating(false);
  };

  const handleToggleActive = async (product: Product) => {
    try {
      await fetch(`/api/admin/catalog/products/${product._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ active: !product.active }),
      });
      fetchProducts();
    } catch {
      setError('Failed to update product');
    }
  };

  const openEdit = (product: Product) => {
    if (editProductId === product._id) {
      setEditProductId(null);
      return;
    }
    setStockProductId(null);
    setEditProductId(product._id);
    setEditName(product.name);
    setEditCategory(product.category);
    setEditPrice(String(product.price));
    setEditDescription(product.description || '');
    setEditInstructions(product.instructions || '');
    setEditImageUrl(product.imageUrl || null);
  };

  const handleEditSave = async (e: React.FormEvent, productId: string) => {
    e.preventDefault();
    setSavingEdit(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/catalog/products/${productId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          name: editName,
          category: editCategory,
          price: editPrice,
          description: editDescription,
          instructions: editInstructions,
          imageUrl: editImageUrl || '',
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEditProductId(null);
        fetchProducts();
      } else {
        setError(data.error || 'Failed to update product');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    }
    setSavingEdit(false);
  };

  const handleDelete = async (product: Product) => {
    if (!window.confirm(`Delete "${product.name}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/admin/catalog/products/${product._id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        fetchProducts();
      } else {
        setError(data.error || 'Failed to delete product');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    }
  };

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockProductId) return;
    setAddingStock(true);
    setError('');
    try {
      const res = await fetch('/api/admin/catalog/stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ productId: stockProductId, credentialsList: stockText }),
      });
      const data = await res.json();
      if (data.success) {
        setStockText('');
        setStockProductId(null);
        fetchProducts();
      } else {
        setError(data.error || 'Failed to add stock');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    }
    setAddingStock(false);
  };

  const [restockQty, setRestockQty] = useState('');
  const [restocking, setRestocking] = useState(false);
  const handleRestock = async () => {
    if (!stockProductId) return;
    const qty = parseInt(restockQty, 10);
    if (isNaN(qty) || qty <= 0) return setError('Enter a valid quantity to add.');
    setRestocking(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/catalog/products/${stockProductId}/restock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ quantity: qty }),
      });
      const data = await res.json();
      if (data.success) {
        setRestockQty('');
        setStockProductId(null);
        fetchProducts();
      } else {
        setError(data.error || 'Failed to restock');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    }
    setRestocking(false);
  };

  const handleBulkFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setError('Please select a .csv file.');
      return;
    }
    setError('');
    setBulkResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      setBulkCsvText(String(reader.result || ''));
      setBulkFileName(file.name);
    };
    reader.onerror = () => setError('Could not read that file - please try again.');
    reader.readAsText(file);
  };

  const handleBulkUpload = async () => {
    if (!bulkCsvText) return;
    setBulkUploading(true);
    setBulkResult(null);
    setError('');
    try {
      const res = await fetch('/api/admin/catalog/bulk-stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ csv: bulkCsvText }),
      });
      const data = await res.json();
      if (data.success) {
        setBulkResult(data);
        setBulkCsvText('');
        setBulkFileName('');
        fetchProducts();
      } else {
        setError(data.error || 'Bulk upload failed');
      }
    } catch (err: any) {
      setError('Network error: ' + err.message);
    }
    setBulkUploading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--primary)]"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6 md:p-8">
      <div className="max-w-5xl mx-auto">
        <Link href="/admin" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--primary)] mb-4 transition-colors">
          ← Back to Admin
        </Link>

        <h1 className="text-3xl font-bold text-gray-800 mb-2">My Catalog (Admin)</h1>
        <p className="text-gray-600 mb-8">Create your own account listings and stock them with credentials - sold directly from your own inventory.</p>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {error}
          </div>
        )}

        <div className="card p-6 mb-8">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Add New Product</h2>
          <form onSubmit={handleCreate} className="grid md:grid-cols-2 gap-4">
            <input
              type="text"
              placeholder="Product name (e.g. Aged Gmail Account)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              required
            />
            <input
              type="text"
              placeholder="Category (e.g. GMAIL)"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input-field"
              required
            />
            <input
              type="number"
              placeholder="Price (₦)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="input-field"
              min="1"
              required
            />
            <input
              type="text"
              placeholder="Short description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-field"
            />
            <textarea
              placeholder="Buyer instructions (optional) - shown after purchase"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="input-field md:col-span-2"
              rows={2}
            />
            <div className="md:col-span-2 flex items-center gap-3">
              {imageUrl && (
                <img src={imageUrl} alt="Preview" className="h-16 w-16 object-cover rounded-lg border border-gray-200" />
              )}
              <label className="text-sm text-gray-500 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1 border border-gray-200 rounded-lg px-3 py-2">
                📷 {imageUrl ? 'Change preview image' : 'Add preview image (optional)'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) readFileAsDataUri(file, setImageUrl, true);
                  }}
                />
              </label>
              {imageUrl && (
                <button type="button" onClick={() => setImageUrl(null)} className="text-xs text-red-500 hover:underline">
                  Remove
                </button>
              )}
            </div>
            <input
              type="url"
              placeholder="...or paste a direct https:// image link instead of uploading"
              value={imageUrl && imageUrl.startsWith('https://') ? imageUrl : ''}
              onChange={(e) => setImageUrl(e.target.value || null)}
              className="input-field md:col-span-2 text-sm"
            />
            <button type="submit" disabled={creating} className="btn-primary md:col-span-2 disabled:opacity-50">
              {creating ? 'Creating...' : 'Create Product'}
            </button>
          </form>
        </div>

        <div className="card p-6 mb-8">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <h2 className="text-lg font-bold text-gray-800">Bulk Stock Upload (CSV)</h2>
            
            <a
              href={CSV_TEMPLATE_URI}
              download="stock-template.csv"
              className="text-sm text-[var(--primary)] hover:underline font-semibold"
            >
              Download CSV Template
            </a>
          </div>
          <p className="text-sm text-gray-500 mb-4">
            Restock several products at once. Two columns required: <span className="font-mono">product</span> (exact
            product name, or its ID) and <span className="font-mono">credentials</span> (delivered to the buyer
            exactly as written). An optional third column, <span className="font-mono">previewurl</span>, lets
            customers view that specific unit before picking it. One row = one unit of stock - use the same
            product name on multiple rows to add multiple units.
          </p>

          <div className="flex items-center gap-3 flex-wrap mb-4">
            <label className="text-sm text-gray-600 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-2 border border-gray-200 rounded-lg px-4 py-2">
              📄 {bulkFileName || 'Choose CSV file...'}
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleBulkFileSelect} />
            </label>
            <button
              onClick={handleBulkUpload}
              disabled={!bulkCsvText || bulkUploading}
              className="btn-primary disabled:opacity-50"
            >
              {bulkUploading ? 'Uploading...' : 'Upload Stock'}
            </button>
            {bulkFileName && !bulkUploading && (
              <button
                type="button"
                onClick={() => { setBulkCsvText(''); setBulkFileName(''); }}
                className="text-xs text-gray-500 hover:text-red-600 underline"
              >
                Clear
              </button>
            )}
          </div>

          {bulkResult && (
            <div className="border-t border-gray-100 pt-4 text-sm space-y-2">
              <p className="font-semibold text-gray-800">
                Added {bulkResult.totalAdded} unit{bulkResult.totalAdded === 1 ? '' : 's'} across{' '}
                {bulkResult.summary.length} product{bulkResult.summary.length === 1 ? '' : 's'}
              </p>
              {bulkResult.summary.length > 0 && (
                <ul className="text-gray-600 space-y-1">
                  {bulkResult.summary.map((s) => (
                    <li key={s.productId}>
                      <span className="font-semibold text-gray-800">{s.productName}</span>: +{s.added}
                    </li>
                  ))}
                </ul>
              )}
              {bulkResult.blankCredentialRows > 0 && (
                <p className="text-amber-600">
                  Skipped {bulkResult.blankCredentialRows} row{bulkResult.blankCredentialRows === 1 ? '' : 's'} with
                  blank credentials.
                </p>
              )}
              {bulkResult.unmatchedRows.length > 0 && (
                <div className="text-red-600">
                  <p className="font-semibold mb-1">
                    {bulkResult.unmatchedRows.length} row{bulkResult.unmatchedRows.length === 1 ? '' : 's'} couldn't
                    be matched to a product - nothing was added for these:
                  </p>
                  <ul className="space-y-0.5">
                    {bulkResult.unmatchedRows.map((u, i) => (
                      <li key={i}>
                        Row {u.row}: "{u.product}"
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-4">
          {products.length === 0 ? (
            <p className="text-gray-500">No products yet — create one above.</p>
          ) : (
            products.map((product) => (
              <div key={product._id} className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="text-lg font-bold text-gray-800">{product.name}</h3>
                      <span className="text-xs font-semibold text-[var(--primary)] bg-primary-50 px-2 py-1 rounded-full">
                        {product.category}
                      </span>
                      <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                        {product.productType === 'physical' ? '📦 Physical' : '💾 Digital'}
                      </span>
                      {!product.active && (
                        <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="text-[var(--primary)] font-bold">₦{product.price.toLocaleString()}</p>
                    <p className="text-sm text-gray-500">
                      {product.soldCount === null
                        ? `${product.availableCount} in stock`
                        : `${product.availableCount} available · ${product.soldCount} sold`}
                    </p>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <button
                      onClick={() => openEdit(product)}
                      className="btn-secondary text-sm py-2 px-4"
                    >
                      {editProductId === product._id ? 'Cancel' : 'Edit'}
                    </button>
                    <button
                      onClick={() => {
                        setEditProductId(null);
                        setStockProductId(stockProductId === product._id ? null : product._id);
                      }}
                      className="btn-secondary text-sm py-2 px-4"
                    >
                      {stockProductId === product._id ? 'Cancel' : product.productType === 'physical' ? 'Restock' : 'Add Stock'}
                    </button>
                    <button
                      onClick={() => handleToggleActive(product)}
                      className="text-sm py-2 px-4 rounded-full border-2 border-gray-300 text-gray-600 font-semibold hover:bg-gray-50 transition-colors"
                    >
                      {product.active ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      onClick={() => handleDelete(product)}
                      className="text-sm py-2 px-4 rounded-full border-2 border-red-500 text-red-600 font-semibold hover:bg-red-50 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {editProductId === product._id && (
                  <form onSubmit={(e) => handleEditSave(e, product._id)} className="mt-4 border-t border-gray-100 pt-4 grid md:grid-cols-2 gap-4">
                    <input
                      type="text"
                      placeholder="Product name"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="input-field"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Category"
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="input-field"
                      required
                    />
                    <input
                      type="number"
                      placeholder="Price (₦)"
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="input-field"
                      min="1"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Short description (optional)"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="input-field"
                    />
                    <textarea
                      placeholder="Buyer instructions (optional) - shown after purchase"
                      value={editInstructions}
                      onChange={(e) => setEditInstructions(e.target.value)}
                      className="input-field md:col-span-2"
                      rows={2}
                    />
                    <div className="md:col-span-2 flex items-center gap-3">
                      {editImageUrl && (
                        <img src={editImageUrl} alt="Preview" className="h-16 w-16 object-cover rounded-lg border border-gray-200" />
                      )}
                      <label className="text-sm text-gray-500 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1 border border-gray-200 rounded-lg px-3 py-2">
                        📷 {editImageUrl ? 'Change preview image' : 'Add preview image (optional)'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) readFileAsDataUri(file, setEditImageUrl, true);
                          }}
                        />
                      </label>
                      {editImageUrl && (
                        <button type="button" onClick={() => setEditImageUrl(null)} className="text-xs text-red-500 hover:underline">
                          Remove
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      placeholder="...or paste a direct https:// image link instead of uploading"
                      value={editImageUrl && editImageUrl.startsWith('https://') ? editImageUrl : ''}
                      onChange={(e) => setEditImageUrl(e.target.value || null)}
                      className="input-field md:col-span-2 text-sm"
                    />
                    <button type="submit" disabled={savingEdit} className="btn-primary md:col-span-2 disabled:opacity-50">
                      {savingEdit ? 'Saving...' : 'Update Product'}
                    </button>
                  </form>
                )}

                {stockProductId === product._id && product.productType !== 'physical' && (
                  <form onSubmit={handleAddStock} className="mt-4 border-t border-gray-100 pt-4">
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Paste one account per line (any format - delivered to the buyer exactly as typed).
                      Add a per-unit preview link with{' '}
                      <span className="font-mono">| https://link-to-screenshot</span> and/or give that
                      specific unit its own price with <span className="font-mono">| 2500</span> - either,
                      both, or neither, in any order. A unit with no price just uses this listing&apos;s
                      regular price. For a document or link-based product (e.g. Working Formats, Working
                      Pictures, Working Tools), each line can also be a link, or an uploaded file appended
                      below - each line becomes one separately sellable unit.
                    </label>
                    <textarea
                      value={stockText}
                      onChange={(e) => setStockText(e.target.value)}
                      className="input-field font-mono text-sm"
                      rows={5}
                      placeholder={'example1@gmail.com:password1 | https://i.imgur.com/preview1.png | 2500\nexample2@gmail.com:password2\nhttps://example.com/picture1.jpg'}
                      required
                    />
                    <div className="flex items-center gap-3 mt-2">
                      <label className="text-sm text-gray-500 hover:text-[var(--primary)] cursor-pointer inline-flex items-center gap-1 border border-gray-200 rounded-lg px-3 py-2">
                        📎 Upload document/file as a new line
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) {
                              readFileAsDataUri(
                                file,
                                (dataUri) => setStockText((prev) => (prev ? `${prev}\n${dataUri}` : dataUri)),
                                false
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                    <button type="submit" disabled={addingStock} className="btn-primary mt-3 text-sm py-2 px-4 disabled:opacity-50">
                      {addingStock ? 'Adding...' : 'Add Stock'}
                    </button>
                  </form>
                )}

                {stockProductId === product._id && product.productType === 'physical' && (
                  <div className="mt-4 border-t border-gray-100 pt-4 flex gap-2">
                    <input
                      type="number"
                      value={restockQty}
                      onChange={(e) => setRestockQty(e.target.value)}
                      placeholder="Quantity to add"
                      className="input-field text-sm flex-1"
                      min={1}
                    />
                    <button onClick={handleRestock} disabled={restocking} className="btn-primary text-sm py-2 px-4 disabled:opacity-50 shrink-0">
                      {restocking ? 'Adding...' : 'Add Stock'}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
