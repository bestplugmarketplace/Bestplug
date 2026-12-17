import axios from 'axios';
import crypto from 'crypto';

const BASE_URL = 'https://hstora.com/api/v1';
const PATH_PREFIX = '/api/v1';

function getCredentials() {
  const apiKey = process.env.HSTORA_API_KEY;
  const apiSecret = process.env.HSTORA_API_SECRET;
  if (!apiKey || !apiSecret) throw new Error('HStora API key not configured');
  return { apiKey, apiSecret };
}

// HStora signs every request over a canonical string built from the method,
// exact path (including /api/v1), raw query string, timestamp, nonce, and a
// hash of the JSON body (empty for GET). See https://hstora.com/api-doc.
function sign(
  apiSecret: string,
  method: string,
  path: string,
  query: string,
  timestamp: string,
  nonce: string,
  bodyHash: string
) {
  const canonical = [method, path, query, timestamp, nonce, bodyHash].join('\n');
  return crypto.createHmac('sha256', apiSecret).update(canonical).digest('hex');
}

async function hstoraRequest(
  method: 'GET' | 'POST',
  routePath: string,
  params?: Record<string, any>,
  body?: Record<string, any>,
  extraHeaders?: Record<string, string>
) {
  const { apiKey, apiSecret } = getCredentials();

  const path = PATH_PREFIX + routePath;
  const searchParams = new URLSearchParams();
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) searchParams.set(k, String(v));
    });
  }
  // Raw query string in the same order we send it, no leading '?' - required
  // by the canonical string rules.
  const query = searchParams.toString();

  const rawBody = body ? JSON.stringify(body) : '';
  const bodyHash = rawBody ? crypto.createHash('sha256').update(rawBody).digest('hex') : '';

  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(16).toString('hex');
  const signature = sign(apiSecret, method, path, query, timestamp, nonce, bodyHash);

  const url = query ? `${BASE_URL}${routePath}?${query}` : `${BASE_URL}${routePath}`;

  const response = await axios({
    method,
    url,
    headers: {
      'X-API-Key': apiKey,
      'X-Timestamp': timestamp,
      'X-Nonce': nonce,
      'X-Signature': signature,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    data: rawBody || undefined,
    timeout: 10000,
    validateStatus: () => true,
  });

  if (response.status >= 400 || response.data?.success === false) {
    throw new Error(response.data?.error?.message || `HStora API error (HTTP ${response.status})`);
  }

  return response.data;
}

export { cleanProviderText } from './providerText';

export interface HstoraProduct {
  id: number;
  name: string;
  slug: string;
  short_description?: string;
  price: number;
  currency: string;
  delivery_type: string;
  stock_available: number;
  product_url?: string;
  updated_at?: string;
  description?: string | null;
  price_tiers?: { min_quantity: number; unit_price: number }[];
  // Only present on the single-product endpoint (GET /products/{id}), not
  // on the /catalog list - confirmed from HStora's own real docs example.
  rules?: { delivery_type: string; instant_delivery: boolean; delivery_data_exposed: boolean };
}

// HStora's /catalog response doesn't document a real category/platform
// field, so this derives one from the product name instead of leaving
// every single product lumped under one "Other" bucket - which is what was
// making /logs a single unbrowsable wall of products on mobile, unlike
// /accounts (AccsZone) which gets real subcategories straight from its API.
// If HStora ever does send an actual category/platform/tag field on an
// item, prefer that over guessing from the name.
const CATEGORY_KEYWORDS: [string, RegExp][] = [
  ['Twitter/X', /\b(twitter|x\.com|\bx\b account)/i],
  ['Instagram', /instagram|\big\b/i],
  ['Facebook', /facebook|\bfb\b/i],
  ['Telegram', /telegram|tdata|\btg\b/i],
  ['TikTok', /tiktok|tik tok/i],
  ['Threads', /\bthreads\b/i],
  ['Discord', /discord/i],
  ['Snapchat', /snapchat|\bsnap\b/i],
  ['LinkedIn', /linkedin/i],
  ['WhatsApp', /whatsapp/i],
  ['Gmail', /gmail|google account/i],
  ['Email', /\bemail\b|outlook|yahoo mail|hotmail/i],
  ['Dating', /tinder|bumble|hinge|dating/i],
  ['Crypto/Betting', /paxful|bovada|binance|coinbase|betting|crypto/i],
];

export function inferHstoraCategory(name: string, raw?: Record<string, any>): string {
  const explicit = raw?.category || raw?.platform || raw?.tag || raw?.group;
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();

  for (const [label, pattern] of CATEGORY_KEYWORDS) {
    if (pattern.test(name)) return label;
  }
  return 'Other';
}

// Full active HStora catalog (~4,000 items, ~40 pages of 100).
//
// Speed, in layers:
//  1. In-memory copy, fresh for 60s.
//  2. Older than 60s (up to 6h): served instantly while ONE background
//     refresh runs (stale-while-revalidate) - customers never wait for it.
//  3. Cold server instance: loads the shared gzipped snapshot from Mongo
//     (a few hundred ms) instead of calling HStora.
//  4. Only with nothing at all does a request wait for HStora, and then
//     pages are fetched 8 at a time instead of one after another.
const FRESH_MS = 60 * 1000;
const STALE_MS = 6 * 60 * 60 * 1000;
const SNAPSHOT_KEY = 'hstora-products';
let productsCache: { at: number; data: HstoraProduct[] } | null = null;
let refreshing: Promise<HstoraProduct[]> | null = null;

async function loadSnapshot(): Promise<{ at: number; data: HstoraProduct[] } | null> {
  try {
    const [{ default: dbConnect }, { default: CacheBlob }, zlib] = await Promise.all([
      import('./mongodb'),
      import('@/models/CacheBlob'),
      import('zlib'),
    ]);
    await dbConnect();
    const doc = await CacheBlob.findOne({ key: SNAPSHOT_KEY }).lean<any>();
    if (!doc?.gz) return null;
    const buf = Buffer.isBuffer(doc.gz) ? doc.gz : Buffer.from(doc.gz.buffer ?? doc.gz);
    const data = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
    return Array.isArray(data) ? { at: new Date(doc.at).getTime(), data } : null;
  } catch (e) {
    console.error('HStora snapshot load failed:', e instanceof Error ? e.message : e);
    return null;
  }
}

async function saveSnapshot(data: HstoraProduct[]) {
  try {
    const [{ default: dbConnect }, { default: CacheBlob }, zlib] = await Promise.all([
      import('./mongodb'),
      import('@/models/CacheBlob'),
      import('zlib'),
    ]);
    await dbConnect();
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(data)), { level: 6 });
    await CacheBlob.updateOne({ key: SNAPSHOT_KEY }, { $set: { at: new Date(), gz } }, { upsert: true });
  } catch (e) {
    console.error('HStora snapshot save failed:', e instanceof Error ? e.message : e);
  }
}

function refresh(): Promise<HstoraProduct[]> {
  if (!refreshing) {
    refreshing = fetchAllProducts()
      .then(async (data) => {
        productsCache = { at: Date.now(), data };
        await saveSnapshot(data);
        return data;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

/** Fetch the catalog from HStora now and update every cache (used by cron). */
export async function refreshHstoraProducts(): Promise<number> {
  return (await refresh()).length;
}

export async function getAllProducts(): Promise<HstoraProduct[]> {
  if (!productsCache) {
    const snap = await loadSnapshot();
    if (snap && Date.now() - snap.at < STALE_MS) productsCache = snap;
  }
  if (productsCache) {
    const age = Date.now() - productsCache.at;
    if (age < FRESH_MS) return productsCache.data;
    if (age < STALE_MS) {
      // after() keeps the serverless function alive until the refresh ends.
      import('./background')
        .then(({ runAfterResponse }) => runAfterResponse(() => refresh().then(() => undefined)))
        .catch(() => refresh().catch(() => {}));
      return productsCache.data;
    }
  }
  try {
    return await refresh();
  } catch (e) {
    if (productsCache) return productsCache.data;
    throw e;
  }
}

async function fetchPage(page: number, limit: number): Promise<any> {
  // One slow/failed page used to empty the whole list; retry it before giving up.
  for (let attempt = 0; ; attempt++) {
    try {
      return await hstoraRequest('GET', '/catalog', { page, limit });
    } catch (e) {
      if (attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

async function fetchAllProducts(): Promise<HstoraProduct[]> {
  const limit = 100;
  const first = await fetchPage(1, limit);
  if (!first?.success || !Array.isArray(first.data?.items)) return [];
  const all: HstoraProduct[] = [...first.data.items];
  const pages = Math.min(Number(first.data.pagination?.pages) || 1, 200);
  const rest = Array.from({ length: pages - 1 }, (_, i) => i + 2);
  const PARALLEL = 8;
  for (let i = 0; i < rest.length; i += PARALLEL) {
    const batch = await Promise.all(rest.slice(i, i + PARALLEL).map((p) => fetchPage(p, limit)));
    for (const d of batch) if (d?.success && Array.isArray(d.data?.items)) all.push(...d.data.items);
  }
  return all;
}

export async function getProduct(id: number | string): Promise<HstoraProduct> {
  const data = await hstoraRequest('GET', `/products/${id}`);
  return data.data;
}

export interface HstoraOrderResult {
  id: number;
  order_number: string;
  external_order_id: string;
  status: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  currency: string;
  delivery_type: string;
  delivery: { available: boolean; items: string[] };
  links: { web_url: string; api_url: string };
}

// external_order_id and Idempotency-Key are both required by HStore on every
// POST /orders - reusing the same idempotency key with the same payload
// safely returns the same order instead of double-charging on a retry.
export async function createOrder(
  productId: number | string,
  quantity: number,
  externalOrderId: string
): Promise<HstoraOrderResult> {
  const data = await hstoraRequest(
    'POST',
    '/orders',
    undefined,
    { product_id: Number(productId), quantity, external_order_id: externalOrderId },
    { 'Idempotency-Key': `idem-${externalOrderId}` }
  );
  return data.data;
}

export async function getOrderByExternalId(externalOrderId: string): Promise<HstoraOrderResult> {
  const data = await hstoraRequest('GET', '/orders/lookup', { external_order_id: externalOrderId });
  return data.data;
}

// Confirmed real response: { "balance": 4.887, "pending_balance": 0,
// "currency": "USD" } - your remaining HStora wallet balance, useful for
// an admin-side "upstream funds remaining" view.
export interface HstoraBalance {
  balance: number;
  pending_balance: number;
  currency: string;
}

export async function getBalance(): Promise<HstoraBalance> {
  const data = await hstoraRequest('GET', '/balance');
  return data.data;
}

// Verifies an incoming webhook's signature - confirmed canonical string
// format from HStora's own docs: TIMESTAMP\nDELIVERY_ID\nEVENT_ID\n
// EVENT_TYPE\nBODY_SHA256, HMAC-SHA256'd with a SEPARATE webhook secret
// (HSTORA_WEBHOOK_SECRET) - not the same secret used to sign your own
// outgoing requests (HSTORA_API_SECRET). Mixing these up would make every
// webhook fail verification.
export function verifyHstoraWebhookSignature(params: {
  timestamp: string;
  deliveryId: string;
  eventId: string;
  eventType: string;
  rawBody: string;
  signature: string;
}): boolean {
  const webhookSecret = process.env.HSTORA_WEBHOOK_SECRET;
  if (!webhookSecret) throw new Error('HStora webhook secret not configured');

  const bodyHash = crypto.createHash('sha256').update(params.rawBody).digest('hex');
  const canonical = [params.timestamp, params.deliveryId, params.eventId, params.eventType, bodyHash].join('\n');
  const expected = crypto.createHmac('sha256', webhookSecret).update(canonical).digest('hex');

  // Constant-time comparison - a plain === check leaks timing information
  // an attacker could use to guess the correct signature byte by byte.
  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from((params.signature || '').toLowerCase(), 'hex');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
