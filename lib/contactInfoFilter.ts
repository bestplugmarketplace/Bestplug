// Blocks messages inside a dispute chat that look like an attempt to
// move the conversation off-platform - exactly the pattern scammers use
// to avoid a paper trail once real money/goods are on the line. This is
// intentionally strict/opinionated per the platform rule shown to both
// parties: "communication outside the platform is strictly prohibited."
//
// False positives are an acceptable tradeoff here - the two parties
// still get plenty of room to actually describe and resolve the issue
// (that's the whole content of most legitimate messages), and a
// legitimate message that gets blocked can simply be rephrased. What
// this must never do is let a *real* handle/number/link slip through.

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

// Matches phone-number-shaped runs of digits (7+ digits, allowing common
// separators) - catches Nigerian local numbers, international numbers
// with a country code, and numbers deliberately broken up with spaces/
// dashes/dots to dodge a naive regex.
const PHONE_RE = /(?:\+?\d[\s.-]?){7,}/;

// Known messaging/social platforms scammers redirect to, plus their
// short-link domains (wa.me, t.me) which are a dead giveaway on their
// own even without the rest of a URL.
const PLATFORM_RE =
  /\b(whats\s?app|telegram|signal|discord|wechat|snapchat|instagram|facebook|imo|viber|skype)\b|wa\.me|t\.me|discord\.gg/i;

// Any URL/domain-shaped text at all - the platform's own chat is the
// only link that should ever be needed here, so this is deliberately
// blanket rather than trying to allow-list "safe" domains.
const URL_RE = /(https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+\.(com|net|org|io|me|ng|co)\b/i;

// Common phrasing that precedes someone about to share contact info,
// even in cases where the info itself is spaced/obfuscated enough to
// dodge the patterns above.
const SOLICIT_RE = /\b(contact me|reach me|add me|text me|call me|my number is|my whatsapp|dm me|add my)\b/i;

export interface FilterResult {
  blocked: boolean;
  reason?: string;
}

export function checkMessageForContactInfo(message: string): FilterResult {
  const text = message.trim();

  if (EMAIL_RE.test(text)) return { blocked: true, reason: 'email address' };
  if (PLATFORM_RE.test(text)) return { blocked: true, reason: 'external messaging platform' };
  if (URL_RE.test(text)) return { blocked: true, reason: 'external link' };
  if (PHONE_RE.test(text)) return { blocked: true, reason: 'phone number' };
  if (SOLICIT_RE.test(text)) return { blocked: true, reason: 'request to contact off-platform' };

  return { blocked: false };
}
