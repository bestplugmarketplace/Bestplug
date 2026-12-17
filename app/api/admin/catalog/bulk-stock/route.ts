import { runAfterResponse } from '@/lib/background';
import { sweepStockAlerts } from '@/lib/stockAlerts';
import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';
import { verifyAdmin } from '@/lib/adminAuth';
import CatalogProduct from '@/models/CatalogProduct';
import CatalogItem from '@/models/CatalogItem';
import { parseCsv } from '@/lib/csv';

// Expected CSV format (header row required):
//   product,credentials,previewurl
//   Aged Gmail Account,user1@gmail.com:pass123,https://i.imgur.com/preview1.png
//   Aged Gmail Account,user2@gmail.com:pass456,
//   Instagram 2019,igacct:secret
//
// Each row is ONE sellable unit - "product" can be either the exact
// product name (case-insensitive) or its Mongo ID, and "credentials" is
// delivered to the buyer exactly as written, same as the single-product
// stock form. The "previewurl" column is optional (omit the column
// entirely, or leave individual cells blank) - lets a customer view that
// specific unit before picking it. Multiple rows for the same product
// just add multiple units.
export async function POST(request: Request) {
  await dbConnect();
  const admin = await verifyAdmin(request);
  if (!admin) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { csv } = await request.json();
  if (!csv || typeof csv !== 'string') {
    return NextResponse.json({ success: false, error: 'CSV content is required' }, { status: 400 });
  }

  const rows = parseCsv(csv);
  if (rows.length < 2) {
    return NextResponse.json(
      { success: false, error: 'CSV needs a header row plus at least one data row' },
      { status: 400 }
    );
  }

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const productCol = header.indexOf('product');
  const credentialsCol = header.indexOf('credentials');
  const previewUrlCol = header.indexOf('previewurl');

  if (productCol === -1 || credentialsCol === -1) {
    return NextResponse.json(
      { success: false, error: 'CSV header must include "product" and "credentials" columns' },
      { status: 400 }
    );
  }

  const dataRows = rows.slice(1);

  // Cache products so we only hit the DB once per unique name/id, even if
  // the CSV has hundreds of rows for the same product.
  const products = await CatalogProduct.find().select('_id name');
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const byNameLower = new Map(products.map((p) => [p.name.trim().toLowerCase(), p]));

  const creditsByProduct = new Map<string, { credentials: string; previewUrl?: string }[]>();
  const unmatchedRows: { row: number; product: string }[] = [];
  let blankCredentialRows = 0;

  dataRows.forEach((cells, idx) => {
    const productRef = (cells[productCol] || '').trim();
    const credentials = (cells[credentialsCol] || '').trim();
    const previewUrlRaw = previewUrlCol !== -1 ? (cells[previewUrlCol] || '').trim() : '';
    const previewUrl = /^https?:\/\/.+/.test(previewUrlRaw) ? previewUrlRaw : undefined;

    if (!productRef) {
      unmatchedRows.push({ row: idx + 2, product: '(blank)' });
      return;
    }
    if (!credentials) {
      blankCredentialRows++;
      return;
    }

    const matched = mongoose.Types.ObjectId.isValid(productRef)
      ? byId.get(productRef)
      : byNameLower.get(productRef.toLowerCase());

    if (!matched) {
      unmatchedRows.push({ row: idx + 2, product: productRef });
      return;
    }

    const key = String(matched._id);
    if (!creditsByProduct.has(key)) creditsByProduct.set(key, []);
    creditsByProduct.get(key)!.push({ credentials, previewUrl });
  });

  const summary: { productId: string; productName: string; added: number }[] = [];
  const docsToInsert: { productId: string; credentials: string; previewUrl?: string; status: 'available' }[] = [];

  for (const [productId, credsList] of creditsByProduct.entries()) {
    const product = byId.get(productId)!;
    credsList.forEach(({ credentials, previewUrl }) => {
      docsToInsert.push({ productId, credentials, previewUrl, status: 'available' });
    });
    summary.push({ productId, productName: product.name, added: credsList.length });
  }

  if (docsToInsert.length > 0) {
    await CatalogItem.insertMany(docsToInsert);
  }

  // Tell customers who asked to be notified (runs after the response is sent).
  runAfterResponse(() => sweepStockAlerts('catalog'));

  return NextResponse.json({
    success: true,
    totalAdded: docsToInsert.length,
    summary,
    unmatchedRows,
    blankCredentialRows,
  });
}
