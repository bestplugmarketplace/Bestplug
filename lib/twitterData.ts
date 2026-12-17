// X (Twitter) public-data lookups for the account checker, via twitterapi.io
// (a third-party data API; needs TWITTERAPI_IO_KEY). Usernames only: this
// never logs in to any account and never receives passwords.
//
// Every function returns 'unknown' rather than guessing when the provider
// errors, rate-limits or times out, so callers can avoid charging for it.

const BASE = 'https://api.twitterapi.io';

export const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;

/** Pull the X username out of one pasted line (handle, @handle, profile link, or "user:pass:email..."). */
export function extractHandle(line: string): string | null {
  const raw = (line || '').trim();
  if (!raw) return null;
  const url = raw.match(/(?:twitter|x)\.com\/@?([A-Za-z0-9_]{1,15})(?:[/?#\s:|;,]|$)/i);
  const first = url ? url[1] : raw.split(/[\s:|;,]+/)[0].replace(/^@/, '');
  return HANDLE_RE.test(first) ? first : null;
}

export type AccountStatus = 'active' | 'suspended' | 'unavailable' | 'not_found' | 'unknown';

export interface AccountResult {
  handle: string;
  status: AccountStatus;
  note?: string;
  followers?: number;
  posts?: number;
  isProtected?: boolean;
}

interface Tweet {
  id: string;
  text: string;
  author: string;
  createdAt: number; // ms, 0 if unknown
  isRetweet: boolean;
  isReply: boolean;
}

// Optional gate called before every provider request (the server installs one
// that spaces requests out to respect the provider's rate limit).
let beforeRequest: (() => Promise<void>) | null = null;
export function setRequestGate(fn: (() => Promise<void>) | null) {
  beforeRequest = fn;
}

async function get(path: string, params: Record<string, string>): Promise<{ http: number; body: any } | null> {
  const key = process.env.TWITTERAPI_IO_KEY;
  if (!key) return null;
  const url = `${BASE}${path}?${new URLSearchParams(params).toString()}`;
  // One short retry when the provider says "too many requests".
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (beforeRequest) await beforeRequest();
      const res = await fetch(url, { headers: { 'X-API-Key': key }, signal: AbortSignal.timeout(9000), cache: 'no-store' });
      if (res.status === 429 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      let body: any = null;
      try {
        body = await res.json();
      } catch {}
      return { http: res.status, body };
    } catch {
      return null;
    }
  }
  return null;
}

export async function lookupAccount(handle: string): Promise<AccountResult> {
  const r = await get('/twitter/user/info', { userName: handle });
  if (!r) return { handle, status: 'unknown', note: 'Could not reach the checker' };
  const msg = String(r.body?.msg || r.body?.message || '');
  if (r.http === 404 || (r.http < 500 && r.http !== 429 && /not\s*found|does(n't| not) exist|no such user/i.test(msg))) {
    return { handle, status: 'not_found', note: 'No account with this username' };
  }
  const data = r.body?.data;
  if (r.http !== 200 || r.body?.status !== 'success' || !data) {
    return { handle, status: 'unknown', note: 'Unclear answer, try again later' };
  }
  if (data.unavailable) {
    const reason = String(data.unavailableReason || '').toLowerCase();
    return {
      handle,
      status: reason === 'suspended' ? 'suspended' : 'unavailable',
      note: reason === 'suspended' ? 'Suspended by X' : String(data.message || data.unavailableReason || 'Unavailable'),
    };
  }
  return {
    handle: String(data.userName || handle),
    status: 'active',
    followers: Number(data.followers ?? data.followers_count ?? 0),
    posts: Number(data.statusesCount ?? data.statuses_count ?? 0),
    isProtected: !!(data.protected ?? data.isProtected),
  };
}

function toTweets(list: any): Tweet[] {
  if (!Array.isArray(list)) return [];
  return list.map((t: any) => {
    const text = String(t?.text || '');
    return {
      id: String(t?.id || ''),
      text,
      author: String(t?.author?.userName || '').toLowerCase(),
      createdAt: Date.parse(String(t?.createdAt || '')) || 0,
      isRetweet: !!t?.retweeted_tweet || /^RT @/.test(text),
      isReply: !!t?.isReply,
    };
  });
}

async function lastTweets(handle: string): Promise<Tweet[] | null> {
  const r = await get('/twitter/user/last_tweets', { userName: handle });
  if (!r || r.http !== 200) return null;
  return toTweets(r.body?.data?.tweets ?? r.body?.tweets);
}

async function search(query: string, queryType: 'Latest' | 'Top'): Promise<Tweet[] | null> {
  const r = await get('/twitter/tweet/advanced_search', { query, queryType });
  if (!r || r.http !== 200 || !Array.isArray(r.body?.tweets)) return null;
  return toTweets(r.body.tweets);
}

export type Visibility = 'yes' | 'no' | 'unknown' | 'skipped';

export interface VisibilityResult {
  handle: string;
  account: AccountResult;
  verdict: 'visible' | 'limited' | 'search_ban_likely' | 'inconclusive' | 'not_active' | 'unknown';
  summary: string;
  lastPostAgeDays: number | null;
  searchLatest: Visibility;
  searchTop: Visibility;
  hashtag: string | null;
  hashtagLatest: Visibility;
  hashtagTop: Visibility;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Outside-in visibility test: does X's own search return this account's posts
 * (Latest and Top tabs), and does a recent hashtag post show under its hashtag?
 * Indicative only - X publishes no official shadowban signal.
 */
export async function checkVisibility(handleIn: string, hashtagIn?: string, now = Date.now()): Promise<VisibilityResult> {
  const account = await lookupAccount(handleIn);
  const handle = account.handle;
  const base: VisibilityResult = {
    handle, account, verdict: 'unknown', summary: '', lastPostAgeDays: null,
    searchLatest: 'skipped', searchTop: 'skipped', hashtag: null, hashtagLatest: 'skipped', hashtagTop: 'skipped',
  };
  if (account.status === 'unknown') return { ...base, summary: account.note || 'Could not check this account right now.' };
  if (account.status !== 'active') return { ...base, verdict: 'not_active', summary: account.note || 'This account is not active.' };
  if (account.isProtected) {
    return { ...base, verdict: 'inconclusive', summary: 'This account is protected (private), so its posts never appear in search.' };
  }

  const timeline = await lastTweets(handle);
  if (timeline === null) return { ...base, summary: 'Could not read recent posts right now. Try again later.' };
  const own = timeline.filter((t) => !t.isRetweet);
  const newest = own.reduce((m, t) => Math.max(m, t.createdAt), 0);
  const ageDays = newest ? Math.floor((now - newest) / DAY) : null;
  base.lastPostAgeDays = ageDays;
  if (!own.length) {
    return { ...base, verdict: 'inconclusive', summary: 'No recent posts of its own to test. Post something, wait a few minutes and check again.' };
  }

  const me = handle.toLowerCase();
  // One at a time: the provider's free tier allows only one request every few seconds.
  const latest = await search(`from:${handle}`, 'Latest');
  const top = latest === null ? null : await search(`from:${handle}`, 'Top');
  if (latest === null) return { ...base, summary: 'Search check failed right now. Try again later.' };
  base.searchLatest = latest.some((t) => t.author === me) ? 'yes' : 'no';
  base.searchTop = top === null ? 'unknown' : top.some((t) => t.author === me) ? 'yes' : 'no';

  // Hashtag test: only meaningful when a recent post of theirs really carries the tag.
  const wanted = (hashtagIn || '').trim().replace(/^#/, '');
  const recent = own.filter((t) => t.createdAt && now - t.createdAt < 7 * DAY);
  let tag: string | null = null;
  if (wanted && /^[\p{L}\p{N}_]{1,60}$/u.test(wanted)) {
    tag = recent.some((t) => t.text.toLowerCase().includes(`#${wanted.toLowerCase()}`)) ? wanted : null;
    if (!tag) base.hashtag = wanted; // remembered so the UI can say "no recent post with #x"
  } else {
    const m = recent.map((t) => t.text.match(/#([\p{L}\p{N}_]{1,60})/u)).find(Boolean);
    tag = m ? m[1] : null;
  }
  if (tag) {
    base.hashtag = tag;
    const hl = await search(`#${tag} from:${handle}`, 'Latest');
    const ht = await search(`#${tag} from:${handle}`, 'Top');
    base.hashtagLatest = hl === null ? 'unknown' : hl.some((t) => t.author === me) ? 'yes' : 'no';
    base.hashtagTop = ht === null ? 'unknown' : ht.some((t) => t.author === me) ? 'yes' : 'no';
  }

  const fresh = ageDays !== null && ageDays <= 7;
  if (base.searchLatest === 'no') {
    return fresh
      ? { ...base, verdict: 'search_ban_likely', summary: 'Recent posts exist but X search does not return them. This account is likely search-banned.' }
      : { ...base, verdict: 'inconclusive', summary: 'Search returned nothing, but the last post is over a week old. Post again and re-check within 3 days for a reliable result.' };
  }
  if (base.hashtagLatest === 'no') {
    return { ...base, verdict: 'limited', summary: `Posts show in search, but the recent #${tag} post does not show under its hashtag.` };
  }
  if (base.searchTop === 'no' || base.hashtagTop === 'no') {
    return { ...base, verdict: 'visible', summary: 'Posts show in search (Latest). Not showing in the Top tab, which is normal for low-engagement posts.' };
  }
  return { ...base, verdict: 'visible', summary: 'Posts show in X search. No sign of a search ban.' };
}
