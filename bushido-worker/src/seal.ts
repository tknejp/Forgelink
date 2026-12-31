import type { Credentials } from './kt';

// The KT login lives only in the client's browser, as an encrypted cookie
// that page scripts can't read. The key lives only on the server. Neither
// side alone can log in to KT.

export const COOKIE = '__Host-kt';
const MAX_AGE = 180 * 24 * 60 * 60;

async function importKey(secret: string): Promise<CryptoKey> {
  const raw = Buffer.from(secret, 'base64');
  if (raw.length !== 32) throw new Error('COOKIE_KEY must be 32 bytes in base64');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(credentials: Credentials, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(credentials));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importKey(secret), plain);
  return Buffer.concat([iv, new Uint8Array(sealed)]).toString('base64url');
}

/** Null for a missing, damaged or foreign cookie. */
export async function unseal(header: string | null, secret: string): Promise<Credentials | null> {
  const value = header?.split(';').map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!value) return null;
  const key = await importKey(secret);
  try {
    const bytes = Buffer.from(value, 'base64url');
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
    return JSON.parse(new TextDecoder().decode(plain)) as Credentials;
  } catch {
    return null;
  }
}

export const setCookie = (value: string) =>
  `${COOKIE}=${value}; Path=/; Max-Age=${value ? MAX_AGE : 0}; HttpOnly; Secure; SameSite=Strict`;
