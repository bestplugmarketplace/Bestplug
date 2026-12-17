import axios from 'axios';

// Client for the upstream supplier's Developer API (Sammy Media).
// SMM orders and "Logs V2" logs are bought through this account: the
// supplier charges THIS site's wallet on their side, and this site
// charges its own customers (with its own markup on top).
//
// Env:
//   SAMMY_API_KEY       - the Developer API key from the supplier account (Secret)
//   SAMMY_API_BASE_URL  - optional, defaults to the supplier's live site

const DEFAULT_BASE_URL = 'https://sammystorelogs.com';

function baseUrl(): string {
  return (process.env.SAMMY_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

export function upstreamConfigured(): boolean {
  return !!process.env.SAMMY_API_KEY;
}

interface UpstreamOptions {
  params?: Record<string, string | number | undefined>;
  body?: Record<string, unknown>;
  timeoutMs?: number;
}

/**
 * One call to the supplier API. Throws an Error with the supplier's own
 * message (never the API key) when the call fails or the supplier answers
 * with an error body.
 */
export async function upstreamRequest<T = any>(
  method: 'GET' | 'POST',
  path: string,
  opts: UpstreamOptions = {},
): Promise<T> {
  const key = process.env.SAMMY_API_KEY;
  if (!key) throw new Error('Supplier API key not configured');

  try {
    const res = await axios.request({
      method,
      url: `${baseUrl()}${path}`,
      params: opts.params,
      data: opts.body,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      timeout: opts.timeoutMs ?? 15000,
    });
    const data = res.data;
    if (data && typeof data === 'object' && !Array.isArray(data) && data.success === false) {
      throw new Error(String(data.error || data.message || 'Supplier request failed'));
    }
    return data as T;
  } catch (e: any) {
    const body = e?.response?.data;
    const message =
      (body && typeof body === 'object' && (body.error || body.message)) ||
      e?.message ||
      'Supplier request failed';
    throw new Error(String(message));
  }
}
