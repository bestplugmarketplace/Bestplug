import Link from 'next/link';
import { headers } from 'next/headers';
import { API_ERRORS, API_SECTIONS, LANGS, codeSample, type ApiEndpoint, type ApiParam, type Lang } from '@/lib/apiDocs';
import CodeBlock from '@/components/devdocs/CodeBlock';
import CodeTabs from '@/components/devdocs/CodeTabs';
import DocsNav from '@/components/devdocs/DocsNav';
import { LangProvider } from '@/components/devdocs/LangContext';
import TryIt from '@/components/devdocs/TryIt';

export const metadata = {
  title: 'Developer API',
  description: 'Connect your app, bot or website to BestPlugMarketplace: numbers, SMM, logs, and Premium & Coins.',
};

// The docs show the domain the reader is on, so child-panel customers see
// their panel's own address in every example.
async function baseUrl(): Promise<string> {
  try {
    const h = await headers();
    const host = h.get('x-forwarded-host') || h.get('host');
    if (host && !host.startsWith('localhost')) return `https://${host}`;
  } catch { /* ignore */ }
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://bestplugmarketplace.com').replace(/\/$/, '');
}

function samplesFor(base: string, ep: ApiEndpoint): Record<Lang, string> {
  const out = {} as Record<Lang, string>;
  for (const l of LANGS) out[l.id] = codeSample(l.id, base, ep);
  return out;
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span
      className={`text-[11px] font-bold px-2 py-0.5 rounded shrink-0 ${
        method === 'GET' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
      }`}
    >
      {method}
    </span>
  );
}

function ParamTable({ title, params }: { title: string; params: ApiParam[] }) {
  return (
    <div className="mb-3">
      <p className="text-xs font-semibold text-gray-500 mb-1.5">{title}</p>
      <div className="border border-gray-200 rounded-lg divide-y divide-gray-200">
        {params.map((p) => (
          <div key={p.name} className="p-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <code className="text-xs font-bold text-gray-800">{p.name}</code>
              <span className="text-[10px] text-gray-500">{p.type}</span>
              <span
                className={`text-[10px] font-semibold px-1.5 rounded ${
                  p.required ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-500'
                }`}
              >
                {p.required ? 'required' : 'optional'}
              </span>
            </div>
            <p className="text-xs text-gray-600 mt-1">{p.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Endpoint({ ep, base }: { ep: ApiEndpoint; base: string }) {
  return (
    <div id={ep.id} className="bg-white border border-gray-200 rounded-xl p-4 scroll-mt-20">
      <h3 className="font-semibold text-gray-800 mb-1.5">{ep.title}</h3>
      <div className="flex items-center gap-2 mb-2 min-w-0">
        <MethodBadge method={ep.method} />
        <code className="text-xs font-mono text-gray-700 break-all">{ep.path}</code>
      </div>
      <p className="text-sm text-gray-600 mb-3">{ep.desc}</p>
      {ep.query?.length ? <ParamTable title="Query parameters" params={ep.query} /> : null}
      {ep.body?.length ? <ParamTable title="Body (JSON)" params={ep.body} /> : null}
      <p className="text-xs font-semibold text-gray-500 mb-1.5">Example request</p>
      <div className="mb-3">
        <CodeTabs samples={samplesFor(base, ep)} />
      </div>
      <p className="text-xs font-semibold text-gray-500 mb-1.5">Example response</p>
      <CodeBlock code={ep.response} label="200 OK" />
      {ep.note && <p className="text-xs text-gray-500 mt-2">💡 {ep.note}</p>}
    </div>
  );
}

function Card({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="bg-white border border-gray-200 rounded-xl p-4 mb-6 scroll-mt-20">
      <h2 className="font-semibold text-gray-800 text-lg mb-2">{title}</h2>
      {children}
    </section>
  );
}

export default async function DevelopersPage() {
  const base = await baseUrl();
  const nav = [
    { id: 'quick-start', title: 'Quick start' },
    { id: 'auth', title: 'Authentication' },
    { id: 'try-it', title: 'Try it' },
    ...API_SECTIONS.map((s) => ({ id: s.id, title: s.title })),
    { id: 'errors', title: 'Errors' },
    { id: 'webhooks', title: 'Webhooks' },
  ];
  const balanceEp = API_SECTIONS[0].endpoints.find((e) => e.id === 'wallet-balance')!;
  const smmOrderEp = API_SECTIONS.find((s) => s.id === 'smm')!.endpoints.find((e) => e.id === 'smm-order')!;

  return (
    <LangProvider>
      <div className="max-w-6xl mx-auto px-4 pt-6 pb-16">
        <Link href="/settings" className="text-sm text-gray-500 hover:text-gray-800 mb-3 inline-block">
          &larr; Back to Settings
        </Link>
        <h1 className="text-2xl font-bold text-gray-800 mb-1">Developer API</h1>
        <p className="text-gray-600 mb-4 max-w-2xl">
          Connect your app, bot or website to BestPlugMarketplace. Anything you can buy on the site, you can buy with the API,
          using the same wallet.
        </p>
        <div className="flex flex-wrap gap-2 mb-4 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-600">
            Base URL: <code className="font-semibold text-gray-800">{base}</code>
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-600">JSON in, JSON out</span>
          <span className="px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-600">Prices in Naira (₦)</span>
        </div>

        <DocsNav items={nav} variant="mobile" />

        <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8 mt-4">
          <aside>
            <DocsNav items={nav} variant="desktop" />
          </aside>

          <main className="min-w-0">
            <Card id="quick-start" title="Quick start">
              <ol className="space-y-4">
                <li>
                  <p className="text-sm font-semibold text-gray-800 mb-1">1. Get your API key</p>
                  <p className="text-sm text-gray-600">
                    Open{' '}
                    <Link href="/settings" className="text-[var(--primary)] font-semibold hover:underline">
                      Settings
                    </Link>{' '}
                    and copy your key. It starts with <code className="text-xs">bestplug_</code>.
                  </p>
                </li>
                <li>
                  <p className="text-sm font-semibold text-gray-800 mb-1.5">2. Check your balance</p>
                  <CodeTabs samples={samplesFor(base, balanceEp)} />
                </li>
                <li>
                  <p className="text-sm font-semibold text-gray-800 mb-1.5">3. Place your first order</p>
                  <CodeTabs samples={samplesFor(base, smmOrderEp)} />
                  <p className="text-xs text-gray-500 mt-2">
                    Get real service ids from <a href="#smm-services" className="text-[var(--primary)] hover:underline">List services</a> first.
                  </p>
                </li>
              </ol>
            </Card>

            <Card id="auth" title="Authentication">
              <p className="text-sm text-gray-600 mb-3">Send your key in the Authorization header on every request:</p>
              <CodeBlock code="Authorization: Bearer bestplug_your_api_key_here" label="Header" />
              <ul className="text-sm text-gray-600 mt-3 space-y-1.5 list-disc pl-5">
                <li>
                  <b>Keep it secret.</b> Anyone with your key can spend your wallet. Never put it in website code people
                  can see (browser JavaScript, mobile apps). Call the API from your server.
                </li>
                <li>If it leaks, regenerate it on Settings. The old key stops working at once.</li>
                <li>
                  <b>Rate limit:</b> 60 requests per minute per key. Every response has{' '}
                  <code className="text-xs">X-RateLimit-Remaining</code>. Going over returns{' '}
                  <code className="text-xs">429</code> with a <code className="text-xs">Retry-After</code> header (seconds to wait).
                </li>
                <li>
                  For POST requests send <code className="text-xs">Content-Type: application/json</code>.
                </li>
              </ul>
            </Card>

            <Card id="try-it" title="Try it">
              <p className="text-sm text-gray-600 mb-3">Paste your key to test it right now.</p>
              <TryIt />
            </Card>

            {API_SECTIONS.map((s) => (
              <section key={s.id} id={s.id} className="mb-8 scroll-mt-20">
                <h2 className="font-semibold text-gray-800 text-lg mb-1">{s.title}</h2>
                <p className="text-sm text-gray-600 mb-3">{s.intro}</p>
                <div className="space-y-4">
                  {s.endpoints.map((ep) => (
                    <Endpoint key={ep.id} ep={ep} base={base} />
                  ))}
                </div>
              </section>
            ))}

            <Card id="errors" title="Errors">
              <p className="text-sm text-gray-600 mb-3">
                A failed request returns an HTTP error code and a JSON body with a readable message:
              </p>
              <CodeBlock code={`{ "success": false, "error": "Insufficient funds" }`} label="400 Bad Request" />
              <div className="mt-3 border border-gray-200 rounded-lg divide-y divide-gray-200">
                {API_ERRORS.map((e) => (
                  <div key={e.status} className="p-2.5 flex gap-3">
                    <code className="text-xs font-bold text-gray-800 w-9 shrink-0 pt-0.5">{e.status}</code>
                    <div>
                      <p className="text-sm text-gray-800">{e.meaning}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{e.fix}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-3">
                Tip: always check <code>res.ok</code> (or the status code) before reading the result, and show the
                &quot;error&quot; text to your users.
              </p>
            </Card>

            <Card id="webhooks" title="Webhooks">
              <p className="text-sm text-gray-600 mb-3">
                Instead of checking again and again, set a webhook URL on{' '}
                <Link href="/settings" className="text-[var(--primary)] font-semibold hover:underline">
                  Settings
                </Link>{' '}
                and we&apos;ll POST to it when something happens on your account. HTTPS only.
              </p>
              <p className="text-xs font-semibold text-gray-500 mb-1.5">Events</p>
              <div className="border border-gray-200 rounded-lg divide-y divide-gray-200 mb-3">
                {[
                  ['number.purchased', 'A virtual number was bought'],
                  ['number.sms_received', 'An SMS code arrived on a number'],
                  ['number.cancelled', 'A number was cancelled and refunded'],
                  ['smm.order_placed', 'An SMM order was placed'],
                  ['account.purchased', 'A logs/account product was bought'],
                ].map(([ev, d]) => (
                  <div key={ev} className="p-2.5">
                    <code className="text-xs font-bold text-gray-800">{ev}</code>
                    <p className="text-xs text-gray-600 mt-0.5">{d}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs font-semibold text-gray-500 mb-1.5">Payload</p>
              <CodeBlock
                label="POST to your URL"
                code={`{
  "event": "number.sms_received",
  "data": { "activationId": "12345", "sms": "123456" },
  "timestamp": "2026-08-07T12:00:00.000Z"
}`}
              />
              <p className="text-xs font-semibold text-gray-500 mt-3 mb-1.5">Check the signature</p>
              <p className="text-sm text-gray-600 mb-2">
                Every webhook has an <code className="text-xs">X-Bestplug-Signature</code> header: an HMAC-SHA256 hex of
                the raw body, signed with your webhook secret (from Settings). Reject requests where it doesn&apos;t match.
              </p>
              <CodeBlock
                label="Node.js"
                code={`const crypto = require('crypto');

function isValid(rawBody, signatureHeader, secret) {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader));
}`}
              />
              <p className="text-xs text-gray-500 mt-3">
                Reply within 8 seconds. We don&apos;t retry failed webhooks, so do slow work after you reply.
              </p>
            </Card>

            <p className="text-xs text-gray-400 mt-8 text-center">
              Need help? Open a ticket on the{' '}
              <Link href="/support" className="hover:underline">
                Support page
              </Link>
              .
            </p>
          </main>
        </div>
      </div>
    </LangProvider>
  );
}
