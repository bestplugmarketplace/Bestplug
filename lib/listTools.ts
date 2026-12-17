// Pure helpers for the free browser tools (list cleaner, WhatsApp link maker).
// Nothing here talks to a server.

export const SEPARATORS: Record<string, string> = { colon: ':', pipe: '|', comma: ',', semicolon: ';', tab: '\t', space: ' ' };

/** Which separator a list most likely uses (looked for in the first lines). */
export function detectSeparator(text: string): string {
  const sample = text.split('\n').filter((l) => l.trim()).slice(0, 20);
  let best = ':';
  let bestScore = 0;
  for (const sep of ['|', ':', ';', ',', '\t']) {
    const counts = sample.map((l) => l.split(sep).length - 1);
    const withSep = counts.filter((c) => c > 0).length;
    if (withSep > bestScore) {
      bestScore = withSep;
      best = sep;
    }
  }
  return best;
}

export interface CleanOptions {
  trim: boolean;
  removeEmpty: boolean;
  dedupe: 'none' | 'line' | 'first'; // 'first' = same first field (username) counts as a duplicate
  sort: 'none' | 'az' | 'za';
  fromSep: string; // separator in the pasted list
  toSep: string; // separator to write ('' = keep)
  keepFields: string; // e.g. "1,2" = keep only 1st and 2nd field; '' = keep all
}

export function cleanList(text: string, o: CleanOptions): { lines: string[]; removed: number; total: number } {
  let lines = text.replace(/\r/g, '').split('\n');
  const total = lines.filter((l) => l.trim()).length;
  if (o.trim) lines = lines.map((l) => l.trim());
  if (o.removeEmpty) lines = lines.filter((l) => l.trim() !== '');

  const keep = o.keepFields
    .split(/[,\s]+/)
    .map((n) => parseInt(n, 10))
    .filter((n) => Number.isInteger(n) && n >= 1);
  const outSep = o.toSep || o.fromSep;
  if (keep.length || (o.toSep && o.toSep !== o.fromSep)) {
    lines = lines.map((l) => {
      if (l.trim() === '') return l;
      const parts = l.split(o.fromSep).map((p) => (o.trim ? p.trim() : p));
      const chosen = keep.length ? keep.map((i) => parts[i - 1]).filter((p) => p !== undefined) : parts;
      return chosen.join(outSep);
    });
  }

  if (o.dedupe !== 'none') {
    const seen = new Set<string>();
    lines = lines.filter((l) => {
      if (l.trim() === '') return true;
      const key = (o.dedupe === 'first' ? l.split(outSep)[0] : l).trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  if (o.sort !== 'none') {
    lines = [...lines].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    if (o.sort === 'za') lines.reverse();
  }
  const kept = lines.filter((l) => l.trim()).length;
  return { lines, removed: total - kept, total };
}

/** Split lines into chunks of `size` lines each. */
export function splitList(lines: string[], size: number): string[][] {
  const n = Math.max(1, Math.floor(size) || 1);
  const out: string[][] = [];
  for (let i = 0; i < lines.length; i += n) out.push(lines.slice(i, i + n));
  return out;
}

/**
 * Turn a typed phone number into international digits for a wa.me link.
 * "0801 234 5678" with country code 234 -> "2348012345678". Returns null if
 * it can't be a real number.
 */
export function waNumber(input: string, countryCode: string): string | null {
  const raw = (input || '').trim();
  const cc = (countryCode || '').replace(/\D/g, '');
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (raw.startsWith('+')) {
    // already international
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (cc && digits.startsWith(cc) && digits.length > cc.length + 7) {
    // typed with the country code but no plus sign
  } else {
    digits = cc + digits.replace(/^0+/, '');
  }
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export function waLink(digits: string, message: string): string {
  const text = (message || '').trim();
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
