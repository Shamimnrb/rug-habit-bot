import { env, createExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import worker from '../../worker/index';

describe('router', () => {
  it('sends /api/ requests to the API', async () => {
    const res = await worker.fetch(new Request('https://rug.example/api/me'), env, createExecutionContext());
    expect(res.status).toBe(401);
  });
});
