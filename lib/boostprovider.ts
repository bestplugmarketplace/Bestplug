import { upstreamRequest } from './sammyUpstream';
import { USD_TO_NGN_RATE } from './pricing';

// SMM supplier adapter.
//
// The rest of the site talks to the SMM supplier in the common "v2 panel"
// shape (action=services / add / status / refill / balance). This site's
// supplier is the Sammy Media Developer API, so each action is translated
// here and the answer is turned back into the v2 shape. Nothing else in the
// codebase needs to know the difference.
//
// Prices: the supplier quotes `rate` in Naira per 1,000. The rest of the
// code treats a provider rate as USD and multiplies by USD_TO_NGN_RATE, so
// the Naira rate is divided by that same rate here - the maths then comes
// back to exactly the supplier's Naira price.
//
// Order ids: the supplier's status/refill calls need THEIR transaction id,
// so that id is returned as the "order" id and stored as the activationId.

const MAX_PARALLEL_STATUS = 6;

function asNumber(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

async function listServices(): Promise<any[]> {
  const data = await upstreamRequest<{ services?: any[] }>('GET', '/api/smm/services', { timeoutMs: 25000 });
  const list = Array.isArray(data?.services) ? data.services : [];
  return list
    // Only plain numeric service ids can be ordered through this adapter.
    .filter((s) => s && /^\d+$/.test(String(s.service)))
    .map((s) => ({
      ...s,
      service: parseInt(String(s.service), 10),
      rate: asNumber(s.rate) / USD_TO_NGN_RATE,
      min: asNumber(s.min),
      max: asNumber(s.max),
    }));
}

async function orderStatus(transactionId: string): Promise<Record<string, any>> {
  const r = await upstreamRequest<any>('GET', '/api/smm/status', { params: { transactionId } });
  return {
    status: r?.status,
    start_count: r?.startCount ?? undefined,
    remains: r?.remains ?? undefined,
    currency: 'NGN',
  };
}

export async function boostproviderRequest(action: string, params: Record<string, any> = {}): Promise<any> {
  switch (action) {
    case 'services':
      return listServices();

    case 'add': {
      const body: Record<string, unknown> = {
        service: String(params.service),
        link: String(params.link),
        quantity: asNumber(params.quantity),
      };
      if (params.runs && params.interval) {
        body.runs = asNumber(params.runs);
        body.interval = asNumber(params.interval);
      }
      const r = await upstreamRequest<any>('POST', '/api/smm/order', { body, timeoutMs: 25000 });
      const id = r?.transactionId;
      if (!id) throw new Error('Order was not confirmed by the supplier');
      return { order: String(id) };
    }

    case 'status': {
      // Batch form: { orders: 'id1,id2,...' } -> { id1: {...}, id2: {...} }
      if (params.orders) {
        const ids = String(params.orders).split(',').map((s) => s.trim()).filter(Boolean);
        const out: Record<string, any> = {};
        for (let i = 0; i < ids.length; i += MAX_PARALLEL_STATUS) {
          const chunk = ids.slice(i, i + MAX_PARALLEL_STATUS);
          const results = await Promise.all(
            chunk.map((id) =>
              orderStatus(id).then(
                (s) => ({ id, s }),
                (e: any) => ({ id, s: { error: String(e?.message || 'Status check failed') } }),
              ),
            ),
          );
          for (const { id, s } of results) out[id] = s;
        }
        return out;
      }
      return orderStatus(String(params.order));
    }

    case 'refill': {
      const r = await upstreamRequest<any>('POST', '/api/smm/refill', {
        body: { transactionId: String(params.order) },
      });
      return { refill: r?.refillId };
    }

    case 'balance': {
      const r = await upstreamRequest<any>('GET', '/api/wallet/balance');
      return { balance: String(asNumber(r?.balance)), currency: 'NGN' };
    }

    default:
      throw new Error(`Unsupported action: ${action}`);
  }
}

// v2 standard "balance" action: {"balance":"123.45","currency":"NGN"}
export async function getBoostproviderBalance(): Promise<{ balance: number; currency: string }> {
  const data = await boostproviderRequest('balance');
  return { balance: parseFloat(data?.balance) || 0, currency: String(data?.currency || 'NGN') };
}
