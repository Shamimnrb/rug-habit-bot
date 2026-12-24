// Proves who is using the in-app screen. Telegram signs the app's launch data (initData) with a key
// derived from our bot token; only Telegram and our Worker know that token, so a valid signature means
// the data really came from Telegram for this user.
const MAX_AGE_SECONDS = 24 * 3600;

async function hmac(key: BufferSource, msg: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg));
}

function toHex(b: ArrayBuffer): string {
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function validateInitData(initData: string, botToken: string, now: number): Promise<{ userId: number; languageCode?: string; firstName?: string } | null> {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const dataCheckString = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmac(new TextEncoder().encode('WebAppData'), botToken);
  if (!sameText(toHex(await hmac(secret, dataCheckString)), hash)) return null;
  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || now / 1000 - authDate > MAX_AGE_SECONDS) return null;
  try {
    const user = JSON.parse(params.get('user') ?? '');
    if (typeof user?.id !== 'number') return null;
    return { userId: user.id, languageCode: typeof user.language_code === 'string' ? user.language_code : undefined, firstName: typeof user.first_name === 'string' ? user.first_name : undefined };
  } catch {
    return null;
  }
}
