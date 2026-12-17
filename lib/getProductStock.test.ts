import { describe, it, expect } from 'vitest';
import { getStock } from './getProductStock';

// Only getStock is tested here - getStockMap itself needs a real
// database (it queries CatalogItem), which is out of scope for this
// pure-function test suite. This still covers the actual accessor logic
// every page reads stock through.
describe('getStock', () => {
  it('returns the value from the stock map for a known product', () => {
    const product = { _id: 'abc123' };
    const stockMap = { abc123: 5 };
    expect(getStock(product, stockMap)).toBe(5);
  });

  it('returns 0 for a product missing from the map entirely', () => {
    const product = { _id: 'unknown-id' };
    expect(getStock(product, {})).toBe(0);
  });

  it('works with a real ObjectId-like value via String() conversion', () => {
    const fakeObjectId = { toString: () => 'objectid123' };
    const product = { _id: fakeObjectId };
    const stockMap = { objectid123: 3 };
    expect(getStock(product as any, stockMap)).toBe(3);
  });
});
