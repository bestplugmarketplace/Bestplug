// Everything an upstream provider (HStora, the SMM panel, ...) writes into a
// product/service name or description passes through here before a customer
// sees it. Rule: nothing that can lead a customer back to the provider may
// appear - no links or domains, no emails, no @handles, no phone numbers, no
// "contact us / join our channel" lines, and no provider brand names.
//
// This is deliberately defensive and applied at the output layer, so it
// still protects us when a provider changes their wording.

// Provider brands that must never be shown. Extend without a deploy by
// setting PROVIDER_BLOCKLIST (comma-separated) in Vercel.
const BUILTIN_BRANDS = [
  'hstora',
  'accszone',
  'benotp',
  'tiger\\s?sms',
  'boostprovider',
  'justanotherpanel',
  'just another panel',
];

function brandPattern(): RegExp {
  const extra = (process.env.PROVIDER_BLOCKLIST || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(${[...BUILTIN_BRANDS, ...extra].join('|')})`, 'i');
}

const URL_RE = /(?:https?:\/\/|www\.)\S+/gi;
// Bare domains / short links such as "hstora.com/x", "t.me/abc", "wa.me/234..".
const DOMAIN_RE =
  /\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|me|ng|co|app|dev|store|shop|xyz|info|biz|site|online|link|ly|gl|cc|tv|us|uk|ru|cn|in)\b(?:\/\S*)?/gi;
const SHORTLINK_RE = /\b(?:t\.me|wa\.me|bit\.ly|discord\.gg|linktr\.ee)\/?\S*/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const HANDLE_RE = /(^|\s)@[a-z0-9_.]{3,}/gi;
// Phone-shaped only: +country-code numbers, 0-prefixed local numbers, or
// 3-3-4 groups. (A plain "digits and dashes" rule wrongly ate "2019-2022".)
const PHONE_RE = /\+\d[\d\s.-]{7,}\d|\b0\d{9,10}\b|\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b/g;

const PLATFORM = 'whats\\s?app|telegram|signal|discord|wechat|snapchat|viber|skype|imo';
// Lines that invite the customer to go elsewhere or talk to someone else.
const OFF_PLATFORM_LINE_RE = new RegExp(
  [
    `\\b(?:contact|reach|message|chat|join|dm|text|add|follow|visit|buy from|order from|purchase from)\\b.*\\b(?:${PLATFORM}|channel|group|our (?:site|website|store|shop)|seller|support)\\b`,
    `\\b(?:${PLATFORM})\\s*(?:group|channel|support|link|number|contact|:)`,
    `\\b(?:alternative|direct|original|official|backup)\\b.*\\b(?:purchase|buy|order|link|site|website)\\b`,
    `\\b(?:purchase|buy|order)\\s+link\\b`,
    `\\brefund policy\\b`,
    `\\bafter-?sales\\b`,
    `\\bcontact (?:us|me|support|the seller)\\b`,
  ].join('|'),
  'i'
);

// Mail-provider names are product information ("registered on gmail.com",
// "format: login:pass:@outlook.com"), not a way back to the seller. A real
// address (someone@gmail.com) or a link (https://gmail.com/...) is still removed.
const MAIL_DOMAIN_RE =
  /\b(?:gmail|googlemail|outlook|hotmail|live|yahoo|icloud|aol|gmx|proton|protonmail|yandex|rambler|mail|zoho|tutanota)\.(?:com|net|ru|me|de)\b(?!\/)/gi;
const MASK = '\u0001';
const maskMailDomains = (s: string): { text: string; found: string[] } => {
  const found: string[] = [];
  const text = s.replace(MAIL_DOMAIN_RE, (m) => {
    found.push(m);
    return `${MASK}${found.length - 1}${MASK}`;
  });
  return { text, found };
};
const unmask = (s: string, found: string[]): string =>
  s.replace(new RegExp(`${MASK}(\\d+)${MASK}`, 'g'), (_m, i) => found[Number(i)] ?? '');

// Non-global copies for .test() (global regexes keep state between calls).
const hasContact = (line: string): boolean => {
  if ([URL_RE, SHORTLINK_RE, EMAIL_RE, PHONE_RE].some((re) => new RegExp(re.source, 'i').test(line))) return true;
  const { text } = maskMailDomains(line);
  return new RegExp(DOMAIN_RE.source, 'i').test(text) || /(^|\s)@[a-z0-9_.]{3,}/i.test(text);
};

function stripLinksAndContacts(s: string): string {
  const first = s.replace(URL_RE, '').replace(SHORTLINK_RE, '').replace(EMAIL_RE, '');
  const { text, found } = maskMailDomains(first);
  return unmask(text.replace(DOMAIN_RE, '').replace(HANDLE_RE, '$1'), found).replace(PHONE_RE, '');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * Providers send descriptions as HTML, sometimes all on one line. Turn that
 * into plain text with real line breaks, so (a) customers never see raw tags
 * and (b) one bad line can be removed without losing the whole description.
 */
export function htmlToText(input: string): string {
  return String(input)
    .replace(/\r\n?/g, '\n')
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    // Keep a link's address next to its text, so the line is still recognised
    // as a link and removed ("Buy at <a href=...>our store</a>").
    .replace(/<\s*a\b[^>]*?href\s*=\s*["']?([^"'\s>]+)[^>]*>/gi, ' $1 ')
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\s*\/?\s*(p|div|ul|ol|li|h[1-6]|tr|table|blockquote|section)[^>]*>/gi, '\n')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    // A bullet whose text landed on the next line ("•\nText") is joined back up.
    .replace(/•\n+(?=\S)/g, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Descriptions: drop whole offending lines, then scrub what remains.
export function cleanProviderText(text?: string | null): string | null {
  if (!text) return null;
  const brand = brandPattern();
  const kept = htmlToText(String(text))
    .split('\n')
    // A line carrying a link/email/number is an invitation to go elsewhere:
    // drop the whole line, not just the link.
    .filter((line) => !brand.test(line) && !OFF_PLATFORM_LINE_RE.test(line) && !hasContact(line))
    .map((line) => stripLinksAndContacts(line).replace(/[ \t]{2,}/g, ' ').trimEnd());
  const cleaned = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return cleaned || null;
}

// Names / categories: never drop the whole value (the product still needs a
// title) - remove provider brands and links/contacts from inside it.
export function cleanProviderName(name?: string | null, fallback = ''): string {
  if (!name) return fallback;
  const brand = new RegExp(brandPattern().source, 'gi');
  const cleaned = stripLinksAndContacts(String(name))
    .replace(brand, '')
    .replace(/[\[\(]\s*[\]\)]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—:|/,]+|[\s\-–—:|/,]+$/g, '')
    .trim();
  return cleaned || fallback;
}
