import dbConnect from './mongodb';
import User from '@/models/User';
import { checkRateLimit } from './rateLimit';

export const DEFAULT_API_LIMIT_PER_MINUTE = 60;

export interface ApiKeyLimitResult {
  /** false = over the limit, answer 429. */
  allowed: boolean;
  limit?: number;
  remaining?: number;
  retryAfterSeconds?: number;
}

// Per-API-key rate limit, run once per request in middleware so an
// over-limit caller gets a clear 429 (it used to look like a bad key: 401).
//
// Two tiers, as before: a cheap pre-check on the raw token (300/min) runs
// before any user lookup, so spamming a garbage key never hits the users
// collection; then the user's real limit (60, or an admin override).
// Unknown keys are let through here and get their normal 401 from the route.
// Any database failure lets the request through rather than blocking it.
export async function checkApiKeyLimit(token: string): Promise<ApiKeyLimitResult> {
  try {
    const pre = await checkRateLimit(`apikey-precheck:${token}`, 300, 60 * 1000);
    if (!pre.allowed) return { allowed: false, limit: 300, remaining: 0, retryAfterSeconds: pre.retryAfterSeconds };

    await dbConnect();
    const user = await User.findOne({ apiKey: token }).select('_id apiRateLimitOverride').lean<{ apiRateLimitOverride?: number }>();
    if (!user) return { allowed: true };

    const limit =
      user.apiRateLimitOverride && user.apiRateLimitOverride > 0 ? user.apiRateLimitOverride : DEFAULT_API_LIMIT_PER_MINUTE;
    const r = await checkRateLimit(`apikey:${token}`, limit, 60 * 1000);
    if (!r.allowed) return { allowed: false, limit, remaining: 0, retryAfterSeconds: r.retryAfterSeconds };
    return { allowed: true, limit, remaining: Math.max(limit - (r.count || 0), 0) };
  } catch (e) {
    console.error('API key rate limit check failed:', e instanceof Error ? e.message : e);
    return { allowed: true };
  }
}

export function apiKeyFromRequest(request: Request): string | null {
  const auth = request.headers.get('authorization') || '';
  const token = auth.split(' ')[1];
  return token && token.startsWith('bestplug_') ? token : null;
}
