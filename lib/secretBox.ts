import crypto from 'crypto';

// AES-256-GCM for secrets we must store (resellers' payment keys).
// Key: GATEWAY_ENCRYPTION_KEY (64 hex chars). Falls back to a key derived
// from JWT_SECRET so it works before that env var is added; once you add
// GATEWAY_ENCRYPTION_KEY, resellers must re-save their keys.

function key(): Buffer {
  const hex = (process.env.GATEWAY_ENCRYPTION_KEY || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(hex)) return Buffer.from(hex, 'hex');
  const base = process.env.JWT_SECRET;
  if (!base) throw new Error('No encryption key configured (set GATEWAY_ENCRYPTION_KEY)');
  return crypto.createHash('sha256').update(`bestplug-gateway:${base}`).digest();
}

export function seal(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}

export function open(sealed: string): string {
  const [v, iv, tag, data] = String(sealed || '').split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Bad sealed value');
  const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
}
