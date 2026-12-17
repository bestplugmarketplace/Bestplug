// Content for the /developers API reference. Kept as plain data so the page
// can render nav, parameter tables and code samples in every language from
// one source.

export type HttpMethod = 'GET' | 'POST';

export interface ApiParam {
  name: string;
  type: 'string' | 'number' | 'boolean';
  required: boolean;
  desc: string;
  example?: string | number;
}

export interface ApiEndpoint {
  id: string;
  title: string;
  method: HttpMethod;
  path: string;
  desc: string;
  /** Query-string parameters (GET). */
  query?: ApiParam[];
  /** JSON body parameters (POST). */
  body?: ApiParam[];
  response: string;
  note?: string;
}

export interface ApiSection {
  id: string;
  title: string;
  intro: string;
  endpoints: ApiEndpoint[];
}

export const API_SECTIONS: ApiSection[] = [
  {
    id: 'account',
    title: 'Account & Wallet',
    intro: 'Check who you are, how much is in your wallet, and your order history.',
    endpoints: [
      {
        id: 'account-me',
        title: 'Get profile',
        method: 'GET',
        path: '/api/account/me',
        desc: 'Your account profile and wallet balance.',
        response: `{
  "success": true,
  "user": {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "walletBalance": 12415.78,
    "createdAt": "2026-01-10T12:00:00.000Z",
    "suspended": false
  }
}`,
      },
      {
        id: 'wallet-balance',
        title: 'Get balance',
        method: 'GET',
        path: '/api/wallet/balance',
        desc: 'Just your current wallet balance, in Naira. The quickest way to test your API key.',
        response: `{ "balance": 12415.78 }`,
      },
      {
        id: 'orders',
        title: 'List orders',
        method: 'GET',
        path: '/api/orders',
        desc: 'Your 100 most recent orders (SMM, logs, premium), newest first.',
        response: `{
  "success": true,
  "orders": [
    {
      "_id": "6650f1c2a1b2c3d4e5f60789",
      "type": "virtual_number",
      "description": "WhatsApp number (usa1)",
      "amount": 350,
      "status": "success",
      "createdAt": "2026-11-18T02:10:00.000Z"
    }
  ]
}`,
        note: 'The "_id" of an SMM order is the transactionId you pass to SMM status and refill.',
      },
    ],
  },
  {
    id: 'numbers',
    title: 'Virtual Numbers',
    intro:
      'Rent a phone number to receive one SMS verification code. Flow: list services → buy → poll status until a code arrives → (or cancel for a refund).',
    endpoints: [
      {
        id: 'numbers-services',
        title: 'List services',
        method: 'GET',
        path: '/api/numbers/provider1/services',
        desc: 'Available services (WhatsApp, Telegram, ...) and live prices for a number pool.',
        query: [{ name: 'pool', type: 'string', required: true, desc: 'Number pool: usa1 or usa2.', example: 'usa1' }],
        response: `{
  "success": true,
  "pool": "usa1",
  "services": [
    { "service": "wa", "name": "WhatsApp", "priceNgn": 350 }
  ]
}`,
      },
      {
        id: 'numbers-buy',
        title: 'Buy a number',
        method: 'POST',
        path: '/api/numbers/provider1/buy',
        desc: 'Buys a number and charges your wallet. Save the orderId: you need it to read the code or cancel.',
        body: [
          { name: 'pool', type: 'string', required: true, desc: 'usa1 or usa2.', example: 'usa1' },
          { name: 'service', type: 'string', required: true, desc: 'The "service" code from List services.', example: 'wa' },
          { name: 'country', type: 'string', required: false, desc: 'Country code. Required by some pools.', example: 'US' },
        ],
        response: `{
  "success": true,
  "orderId": "12345",
  "phoneNumber": "+15551234567",
  "pool": "usa1",
  "price": 350,
  "newBalance": 12065.78
}`,
      },
      {
        id: 'numbers-status',
        title: 'Check for code',
        method: 'GET',
        path: '/api/numbers/provider1/status',
        desc: 'Checks whether the SMS code has arrived. Poll every 5–10 seconds.',
        query: [{ name: 'id', type: 'string', required: true, desc: 'The orderId from Buy a number.', example: '12345' }],
        response: `{ "success": true, "status": "received", "code": "123456" }`,
        note: 'Numbers with no code are cancelled and refunded automatically shortly before their time runs out.',
      },
      {
        id: 'numbers-cancel',
        title: 'Cancel & refund',
        method: 'POST',
        path: '/api/numbers/provider1/cancel',
        desc: 'Cancels a number that has not received a code yet and refunds your wallet.',
        body: [{ name: 'activationId', type: 'string', required: true, desc: 'The orderId from Buy a number.', example: '12345' }],
        response: `{ "success": true }`,
      },
    ],
  },
  {
    id: 'smm',
    title: 'SMM (Social Growth)',
    intro: 'Followers, likes, views and more. Flow: list services → place order → check status → refill if supported.',
    endpoints: [
      {
        id: 'smm-services',
        title: 'List services',
        method: 'GET',
        path: '/api/smm/services',
        desc: 'All SMM services with live prices. "rate" is the price per 1,000 in Naira.',
        response: `{
  "success": true,
  "services": [
    { "service": 1234, "name": "Instagram Followers", "rate": 45.5, "min": 100, "max": 50000, "refill": true }
  ]
}`,
      },
      {
        id: 'smm-order',
        title: 'Place order',
        method: 'POST',
        path: '/api/smm/order',
        desc: 'Places an order and charges your wallet. Save transactionId to track it.',
        body: [
          { name: 'service', type: 'string', required: true, desc: 'The "service" id from List services.', example: '1234' },
          { name: 'link', type: 'string', required: true, desc: 'Profile or post link.', example: 'https://instagram.com/yourpage' },
          { name: 'quantity', type: 'number', required: true, desc: 'Between the service min and max.', example: 1000 },
          { name: 'runs', type: 'number', required: false, desc: 'Drip-feed: number of deliveries. Send with interval.', example: 5 },
          { name: 'interval', type: 'number', required: false, desc: 'Drip-feed: minutes between deliveries. Send with runs.', example: 30 },
        ],
        response: `{
  "success": true,
  "orderId": "998877",
  "transactionId": "6650f1c2a1b2c3d4e5f60789",
  "newBalance": 11815.78
}`,
      },
      {
        id: 'smm-status',
        title: 'Order status',
        method: 'GET',
        path: '/api/smm/status',
        desc: 'Real delivery progress of an SMM order.',
        query: [{ name: 'transactionId', type: 'string', required: true, desc: 'From Place order (or "_id" in List orders).', example: '6650f1c2a1b2c3d4e5f60789' }],
        response: `{ "success": true, "status": "In progress", "startCount": 1204, "remains": 320 }`,
      },
      {
        id: 'smm-refill',
        title: 'Request refill',
        method: 'POST',
        path: '/api/smm/refill',
        desc: 'Asks for a refill on a past order, if the service supports refills.',
        body: [{ name: 'transactionId', type: 'string', required: true, desc: 'From Place order.', example: '6650f1c2a1b2c3d4e5f60789' }],
        response: `{ "success": true, "refillId": "456" }`,
      },
    ],
  },
  {
    id: 'logs',
    title: 'Logs (Accounts)',
    intro: 'Ready-made accounts delivered instantly. Flow: list products → (optional) product details → buy.',
    endpoints: [
      {
        id: 'logs-products',
        title: 'List products',
        method: 'GET',
        path: '/api/logs/products',
        desc: 'All listings with live price and stock.',
        response: `{
  "success": true,
  "products": [
    { "id": "buyacc2_381", "name": "Aged Gmail Account", "price": 2415, "stock": 12, "category": "Gmail" }
  ],
  "count": 1
}`,
      },
      {
        id: 'logs-product',
        title: 'Product details',
        method: 'GET',
        path: '/api/logs/products/{id}',
        desc: 'One product with its full description (account format, rules). Replace {id} with the product id.',
        response: `{
  "success": true,
  "product": {
    "id": "buyacc2_381",
    "name": "Aged Gmail Account",
    "price": 2415,
    "stock": 12,
    "instructions": "Format: email:password:recovery"
  }
}`,
      },
      {
        id: 'logs-buy',
        title: 'Buy',
        method: 'POST',
        path: '/api/logs/buy',
        desc: 'Buys accounts and charges your wallet. The account details appear in List orders.',
        body: [
          { name: 'productId', type: 'string', required: true, desc: 'The "id" from List products (with the buyacc2_ prefix).', example: 'buyacc2_381' },
          { name: 'amount', type: 'number', required: true, desc: 'How many to buy.', example: 1 },
        ],
        response: `{ "success": true, "newBalance": 9150.78 }`,
      },
    ],
  },
  {
    id: 'premium',
    title: 'Premium & Coins',
    intro:
      'App premium plans and coin top-ups (Telegram Premium & Stars, TikTok coins, YouTube, game currency...). Orders are delivered by our team: place the order, then check its status.',
    endpoints: [
      {
        id: 'premium-products',
        title: 'List products',
        method: 'GET',
        path: '/api/premium/products',
        desc: 'Everything on sale with your price. Each product has options (plans or amounts) and tells you what to send as the recipient.',
        response: `{
  "success": true,
  "products": [
    {
      "id": "6650f1c2a1b2c3d4e5f60001",
      "title": "Telegram Premium",
      "kind": "premium",
      "recipientLabel": "Telegram username",
      "options": [ { "id": "6650f1c2a1b2c3d4e5f60002", "label": "3 months", "price": 21500 } ]
    }
  ]
}`,
      },
      {
        id: 'premium-order',
        title: 'Place order',
        method: 'POST',
        path: '/api/premium/order',
        desc: 'Charges your wallet and queues the order. It starts as "pending".',
        body: [
          { name: 'productId', type: 'string', required: true, desc: 'The product "id" from List products.', example: '6650f1c2a1b2c3d4e5f60001' },
          { name: 'optionId', type: 'string', required: true, desc: 'The option "id" from List products.', example: '6650f1c2a1b2c3d4e5f60002' },
          { name: 'recipient', type: 'string', required: true, desc: 'What the product asks for (recipientLabel): username, email or player ID.', example: '@username' },
          { name: 'note', type: 'string', required: false, desc: 'Anything we should know. Never send passwords.', example: '' },
        ],
        response: `{ "success": true, "orderId": "6650f1c2a1b2c3d4e5f60789", "price": 21500, "newBalance": 9150.78, "status": "pending" }`,
      },
      {
        id: 'premium-orders',
        title: 'My orders & status',
        method: 'GET',
        path: '/api/premium/orders',
        desc: 'Your 50 latest Premium & Coins orders. status is pending, success (delivered) or refunded.',
        response: `{
  "success": true,
  "orders": [
    { "id": "6650f1c2a1b2c3d4e5f60789", "title": "Telegram Premium", "option": "3 months", "recipient": "@username", "amount": 21500, "status": "success", "message": "3 months sent to @username." }
  ]
}`,
        note: 'Refunded orders go straight back to your wallet.',
      },
    ],
  },
  {
    id: 'support',
    title: 'Support',
    intro: 'Open a ticket without leaving your app.',
    endpoints: [
      {
        id: 'support-ticket',
        title: 'Open ticket',
        method: 'POST',
        path: '/api/support/tickets',
        desc: 'Creates a support ticket. Replies show on the Support page.',
        body: [
          { name: 'subject', type: 'string', required: true, desc: 'Short title.', example: 'Order issue' },
          { name: 'message', type: 'string', required: true, desc: 'What happened. Include the order id.', example: 'My order #123 did not arrive.' },
        ],
        response: `{ "success": true, "ticket": { "_id": "...", "status": "pending" } }`,
      },
    ],
  },
];

export const API_ERRORS: { status: number; meaning: string; fix: string }[] = [
  { status: 400, meaning: 'Bad request, or not enough balance.', fix: 'Read the "error" message. Check required fields, or fund your wallet if it says "Insufficient funds".' },
  { status: 401, meaning: 'Missing or wrong API key.', fix: 'Check the Authorization header: "Bearer bestplug_...". Regenerated keys replace the old one.' },
  { status: 403, meaning: 'Account suspended.', fix: 'Contact support.' },
  { status: 404, meaning: 'Not found.', fix: 'Check the id or path.' },
  { status: 429, meaning: 'Too many requests (over your per-minute limit).', fix: 'Wait the number of seconds in the Retry-After header, then continue more slowly.' },
  { status: 500, meaning: 'Something failed on our side or at the provider.', fix: 'Retry once after a few seconds. If you were charged, your wallet is refunded automatically.' },
  { status: 503, meaning: 'Service temporarily unavailable.', fix: 'Try again later.' },
];

// ---------- code samples ----------

export type Lang = 'curl' | 'js' | 'python' | 'php';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'curl', label: 'cURL' },
  { id: 'js', label: 'JavaScript' },
  { id: 'python', label: 'Python' },
  { id: 'php', label: 'PHP' },
];

const KEY = 'bestplug_your_api_key_here';

function exampleValue(p: ApiParam): string | number {
  if (p.example !== undefined) return p.example;
  return p.type === 'number' ? 1 : 'value';
}

function bodyObject(ep: ApiEndpoint): Record<string, string | number> | null {
  if (!ep.body?.length) return null;
  const o: Record<string, string | number> = {};
  for (const p of ep.body) if (p.required) o[p.name] = exampleValue(p);
  return o;
}

function fullUrl(base: string, ep: ApiEndpoint): string {
  let path = ep.path.replace('{id}', 'buyacc2_381');
  if (ep.query?.length) {
    const qs = ep.query.map((p) => `${p.name}=${encodeURIComponent(String(exampleValue(p)))}`).join('&');
    path += `?${qs}`;
  }
  return `${base}${path}`;
}

export function codeSample(lang: Lang, base: string, ep: ApiEndpoint): string {
  const url = fullUrl(base, ep);
  const body = bodyObject(ep);
  const json = body ? JSON.stringify(body, null, 2) : '';

  if (lang === 'curl') {
    if (!body) return `curl "${url}" \\\n  -H "Authorization: Bearer ${KEY}"`;
    return `curl -X POST "${url}" \\\n  -H "Authorization: Bearer ${KEY}" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body)}'`;
  }

  if (lang === 'js') {
    if (!body)
      return `const res = await fetch("${url}", {\n  headers: { Authorization: "Bearer ${KEY}" },\n});\nconst data = await res.json();\nconsole.log(data);`;
    return `const res = await fetch("${url}", {\n  method: "POST",\n  headers: {\n    Authorization: "Bearer ${KEY}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify(${json.replace(/\n/g, '\n  ')}),\n});\nconst data = await res.json();\nconsole.log(data);`;
  }

  if (lang === 'python') {
    if (!body)
      return `import requests\n\nres = requests.get(\n    "${url}",\n    headers={"Authorization": "Bearer ${KEY}"},\n)\nprint(res.json())`;
    const py = json.replace(/\n/g, '\n    ');
    return `import requests\n\nres = requests.post(\n    "${url}",\n    headers={"Authorization": "Bearer ${KEY}"},\n    json=${py},\n)\nprint(res.json())`;
  }

  // php
  const phpArr = body
    ? `[\n${Object.entries(body)
        .map(([k, v]) => `    '${k}' => ${typeof v === 'number' ? v : `'${v}'`},`)
        .join('\n')}\n]`
    : '';
  if (!body)
    return `<?php\n$ch = curl_init("${url}");\ncurl_setopt($ch, CURLOPT_HTTPHEADER, ["Authorization: Bearer ${KEY}"]);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n$data = json_decode(curl_exec($ch), true);\nprint_r($data);`;
  return `<?php\n$ch = curl_init("${url}");\ncurl_setopt($ch, CURLOPT_POST, true);\ncurl_setopt($ch, CURLOPT_HTTPHEADER, [\n    "Authorization: Bearer ${KEY}",\n    "Content-Type: application/json",\n]);\ncurl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(${phpArr.replace(/\n/g, '\n')}));\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n$data = json_decode(curl_exec($ch), true);\nprint_r($data);`;
}
