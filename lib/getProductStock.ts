import CatalogItem from '@/models/CatalogItem';

interface StockableProduct {
  _id: any;
  productType?: 'digital' | 'physical';
  physicalStock?: number;
}

// Centralizes stock computation, which used to be independently
// reimplemented in /api/catalog/products, /api/marketplace/products, and
// /api/seller/products - that duplication is exactly what let a real bug
// slip through (physical stock computed correctly on one page, silently
// ignored on another, for the same kind of product). One place to get
// this right instead of three.
//
// Digital stock is a live count of unsold CatalogItem rows; physical
// stock is just the stored quantity - callers never need to know which
// is which, this handles the branch internally.
export async function getStockMap(products: StockableProduct[]): Promise<Record<string, number>> {
  const digitalIds = products.filter((p) => p.productType !== 'physical').map((p) => p._id);

  const counts = digitalIds.length
    ? await CatalogItem.aggregate([
        { $match: { status: 'available', productId: { $in: digitalIds } } },
        { $group: { _id: '$productId', count: { $sum: 1 } } },
      ])
    : [];

  const stockMap: Record<string, number> = {};
  for (const c of counts) stockMap[String(c._id)] = c.count;

  for (const p of products) {
    if (p.productType === 'physical') {
      stockMap[String(p._id)] = p.physicalStock ?? 0;
    }
  }

  return stockMap;
}

// Convenience accessor - defaults to 0 for a product missing from the
// map entirely (shouldn't happen if it went through getStockMap, but
// safer than an undefined leaking into a price/stock comparison).
export function getStock(product: StockableProduct, stockMap: Record<string, number>): number {
  return stockMap[String(product._id)] ?? 0;
}
