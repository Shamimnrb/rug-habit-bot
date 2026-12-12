// Talks to our Worker. Every call carries Telegram's signed note so the Worker knows who is asking.
import { webApp } from './telegram';

export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { 'X-Telegram-Init-Data': webApp()?.initData ?? '', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'error');
  return data as T;
}

/** Sends a picture as it is (used for the share card). */
async function upload<T>(path: string, blob: Blob): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'X-Telegram-Init-Data': webApp()?.initData ?? '', 'Content-Type': blob.type || 'image/png' }, body: blob });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'error');
  return data as T;
}

export const api = {
  upload,
  get: <T>(path: string) => call<T>('GET', path),
  post: <T>(path: string, body?: unknown) => call<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => call<T>('PATCH', path, body),
  del: <T = void>(path: string) => call<T>('DELETE', path),
};
