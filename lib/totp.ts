// Time-based one-time codes (RFC 6238, the standard authenticator-app
// algorithm: SHA-1, 6 digits, 30-second steps). Runs entirely in the browser
// via Web Crypto - the secret key is never sent anywhere.

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Accepts a bare key (spaces/dashes/lowercase fine) or a full otpauth:// link. */
export function extractSecret(input: string): string {
  const raw = (input || '').trim();
  const m = raw.match(/[?&]secret=([^&\s]+)/i);
  const key = m ? decodeURIComponent(m[1]) : raw;
  return key.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
}

export function base32Decode(secret: string): Uint8Array {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of secret) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error('That key contains characters that are not valid (use A-Z and 2-7).');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
      value &= (1 << bits) - 1; // keep only the leftover bits (avoids 32-bit overflow)
    }
  }
  if (!out.length) throw new Error('That key is too short.');
  return new Uint8Array(out);
}

export async function totp(secretInput: string, nowMs = Date.now(), digits = 6, stepSeconds = 30): Promise<string> {
  const keyBytes = base32Decode(extractSecret(secretInput));
  let counter = Math.floor(nowMs / 1000 / stepSeconds);
  const msg = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    msg[i] = counter & 0xff;
    counter = Math.floor(counter / 256);
  }
  const key = await crypto.subtle.importKey('raw', keyBytes as BufferSource, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg as BufferSource));
  const offset = mac[mac.length - 1] & 0x0f;
  const bin =
    ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
