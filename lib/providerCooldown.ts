import { NextResponse } from 'next/server';
import dbConnect from './mongodb';
import ProviderCooldown from '@/models/ProviderCooldown';
import { sendTelegramMessage } from './telegram';

// When an upstream provider runs out of balance, pause that service for a
// few minutes instead of letting every customer pay, fail and get refunded.
// New orders are refused up front with a friendly "cool down" message, and
// the admin gets one Telegram alert per cool-down.

export type ServiceKey = 'smm' | 'logs' | 'numbers' | 'numbers2';

export const SERVICE_LABELS: Record<ServiceKey, string> = {
  smm: 'SMM',
  logs: 'Logs',
  numbers: 'Virtual Numbers',
  numbers2: 'Virtual Numbers (server 2)',
};

const PROVIDER_NAMES: Record<ServiceKey, string> = {
  smm: 'SMM provider',
  logs: 'HStora',
  numbers: 'BenOTP',
  numbers2: 'TigerSMS',
};

const MINUTES = Math.max(1, parseInt(process.env.PROVIDER_COOLDOWN_MINUTES || '10', 10) || 10);
const CACHE_MS = 15_000;
let cache: { at: number; map: Map<string, Date> } | null = null;

const LOW_BALANCE_RE =
  /insufficient|not enough (balance|funds|money|credit)|low balance|balance (is )?(too low|low|insufficient|empty)|no_?balance|out of (balance|funds|credit)|top ?up your|fund your (account|wallet)|zero balance/i;

function errorText(err: unknown): string {
  const e: any = err;
  const parts = [e?.message, typeof e === 'string' ? e : null];
  const data = e?.response?.data;
  if (data) parts.push(typeof data === 'string' ? data : JSON.stringify(data));
  return parts.filter(Boolean).join(' ');
}

export function isLowBalanceError(err: unknown): boolean {
  return LOW_BALANCE_RE.test(errorText(err));
}

async function activeMap(fresh = false): Promise<Map<string, Date>> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.map;
  try {
    await dbConnect();
    const rows = await ProviderCooldown.find({ until: { $gt: new Date() } }).select('key until').lean();
    const map = new Map(rows.map((r: any) => [r.key as string, new Date(r.until)]));
    cache = { at: Date.now(), map };
    return map;
  } catch {
    return cache?.map || new Map();
  }
}

export async function getCooldowns() {
  const map = await activeMap();
  return [...map.entries()].map(([key, until]) => ({
    key,
    label: SERVICE_LABELS[key as ServiceKey] || key,
    until,
    minutesLeft: Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000)),
  }));
}

export const cooldownMessage = (minutes: number, refunded = false) =>
  `⏳ This service is on a quick cool down - back in about ${minutes} minute${minutes === 1 ? '' : 's'}.` +
  (refunded ? ' Your wallet has been refunded.' : ' You have not been charged.') +
  ' Please try again shortly.';

/** Call before charging the customer. Returns a response to send if the service is cooling down. */
export async function cooldownResponse(key: ServiceKey): Promise<NextResponse | null> {
  const until = (await activeMap()).get(key);
  if (!until) return null;
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000));
  return NextResponse.json(
    { success: false, cooldown: true, retryAfterMinutes: minutes, error: cooldownMessage(minutes) },
    { status: 503, headers: { 'Retry-After': String(minutes * 60) } },
  );
}

/**
 * Call in the provider-failure catch, AFTER refunding the customer. If the
 * failure is the provider being out of balance, starts a cool down, alerts
 * the admin and returns the response to send; otherwise returns null.
 */
export async function handleProviderFailure(key: ServiceKey, err: unknown): Promise<NextResponse | null> {
  if (!isLowBalanceError(err)) return null;
  const until = new Date(Date.now() + MINUTES * 60_000);
  try {
    await dbConnect();
    const prev = await ProviderCooldown.findOneAndUpdate(
      { key },
      { $set: { until, reason: errorText(err).slice(0, 300) } },
      { upsert: true, returnDocument: 'before' },
    ).lean<any>();
    cache = null;
    const wasActive = prev && new Date(prev.until).getTime() > Date.now();
    if (!wasActive) {
      sendTelegramMessage(
        `🧊 ${SERVICE_LABELS[key]} paused for ${MINUTES} min: ${PROVIDER_NAMES[key]} is out of balance.\n` +
          `Top up ${PROVIDER_NAMES[key]}, then clear it in Admin (or it resumes by itself).`,
      ).catch(() => {});
    }
  } catch (e) {
    console.error('Could not start provider cool down:', e instanceof Error ? e.message : e);
  }
  return NextResponse.json(
    { success: false, cooldown: true, retryAfterMinutes: MINUTES, error: cooldownMessage(MINUTES, true) },
    { status: 503, headers: { 'Retry-After': String(MINUTES * 60) } },
  );
}

export async function clearCooldown(key?: ServiceKey) {
  await dbConnect();
  await ProviderCooldown.deleteMany(key ? { key } : {});
  cache = null;
}
