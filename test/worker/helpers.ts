// Test helpers: sign Telegram Mini App initData the same way Telegram does.
async function hmac(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg));
}
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function signInitData(user: Record<string, unknown>, token: string, authDateSec: number): Promise<string> {
  const fields: Record<string, string> = { auth_date: String(authDateSec), query_id: 'AAE', user: JSON.stringify(user) };
  const dcs = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const secret = await hmac(new TextEncoder().encode('WebAppData'), token);
  const hash = hex(await hmac(secret, dcs));
  return new URLSearchParams({ ...fields, hash }).toString();
}

export const TOKEN = '123456:TEST-TOKEN';
