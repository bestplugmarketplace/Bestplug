import dbConnect from '@/lib/mongodb';
import ProviderAlertState from '@/models/ProviderAlertState';
import { sendTelegramMessage } from '@/lib/telegram';
import { USD_TO_NGN_RATE } from '@/lib/pricing';
import { getBalance as getHstoraBalance } from '@/lib/hstora';
import { getAll2ActiveActivations } from '@/lib/benotp';
import { getBoostproviderBalance } from '@/lib/boostprovider';
import { getBalance as getTigerBalance } from '@/lib/tigerSms';

const LOW_USD = parseFloat(process.env.PROVIDER_LOW_BALANCE_USD || '5');
const REALERT_HOURS = 6;
const CHECK_EVERY_MS = 15 * 60 * 1000;
let lastCheckAt = 0;

export interface ProviderBalance {
  name: string;
  usd: number | null; // null = couldn't convert / couldn't read
  raw?: string;
  error?: string;
}

function toUsd(amount: number, currency: string): number | null {
  const c = (currency || '').toUpperCase();
  if (c === 'USD' || c === 'USDT' || c === '$') return amount;
  if (c === 'NGN' || c === '₦') return amount / USD_TO_NGN_RATE;
  return null;
}

async function read(name: string, fn: () => Promise<{ amount: number; currency: string }>): Promise<ProviderBalance> {
  try {
    const { amount, currency } = await fn();
    return { name, usd: toUsd(amount, currency), raw: `${amount} ${currency}`.trim() };
  } catch (e: any) {
    return { name, usd: null, error: e?.message || 'failed' };
  }
}

export async function fetchProviderBalances(): Promise<ProviderBalance[]> {
  const jobs: Promise<ProviderBalance>[] = [];
  if (process.env.HSTORA_API_KEY && process.env.HSTORA_API_SECRET) {
    jobs.push(read('HStora (logs)', async () => {
      const b = await getHstoraBalance();
      return { amount: Number(b.balance), currency: b.currency };
    }));
  }
  if (process.env.BENOTP_API_KEY) {
    jobs.push(read('BenOTP (numbers)', async () => {
      const b = await getAll2ActiveActivations();
      return { amount: b.balance, currency: b.currency };
    }));
  }
  if (process.env.SAMMY_API_KEY) {
    jobs.push(read('Supplier wallet (SMM + Logs V2)', async () => {
      const b = await getBoostproviderBalance();
      return { amount: b.balance, currency: b.currency };
    }));
  }
  if (process.env.TIGER_SMS_API_KEY) {
    // Tiger reports a bare number; its account is USD.
    jobs.push(read('TigerSMS (numbers)', async () => ({ amount: await getTigerBalance(), currency: 'USD' })));
  }
  return Promise.all(jobs);
}

/**
 * Check every provider wallet and Telegram the admin about any below the
 * threshold (default $5, PROVIDER_LOW_BALANCE_USD). Re-alerts at most every
 * 6 hours per provider; resets as soon as the wallet is topped up.
 * `force` skips the 15-minute throttle (used by the daily cron).
 */
export async function checkProviderBalances(opts: { force?: boolean } = {}) {
  const now = Date.now();
  if (!opts.force && now - lastCheckAt < CHECK_EVERY_MS) return [];
  lastCheckAt = now;

  await dbConnect();
  const balances = await fetchProviderBalances();
  const alerts: string[] = [];

  for (const b of balances) {
    if (b.usd === null) continue; // unreadable: logged elsewhere, don't spam alerts
    if (b.usd >= LOW_USD) {
      await ProviderAlertState.updateOne({ provider: b.name }, { $unset: { lastAlertAt: '' } });
      continue;
    }
    const state = await ProviderAlertState.findOne({ provider: b.name }).lean<any>();
    const recently = state?.lastAlertAt && now - new Date(state.lastAlertAt).getTime() < REALERT_HOURS * 3600 * 1000;
    if (recently) continue;
    await ProviderAlertState.updateOne({ provider: b.name }, { $set: { lastAlertAt: new Date() } }, { upsert: true });
    alerts.push(`• <b>${b.name}</b>: about $${b.usd.toFixed(2)} (${b.raw}) left`);
  }

  if (alerts.length) {
    await sendTelegramMessage(
      `⚠️ <b>Low provider balance</b> (below $${LOW_USD})\n${alerts.join('\n')}\n\nTop up soon so customer orders don't fail.`
    );
  }
  return balances;
}

/** Cheap hook for purchase routes: throttled, never throws. */
export async function maybeCheckProviderBalances() {
  try {
    await checkProviderBalances();
  } catch (e: any) {
    console.error('[provider balance check failed]', e?.message || e);
  }
}
