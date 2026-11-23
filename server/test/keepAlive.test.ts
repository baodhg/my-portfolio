import { createExecutionContext, createScheduledController, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env.ts';
import { keepAlive, scheduledHandler } from '../src/keepAlive.ts';
import { memoryStore, supabaseStore } from '../src/modules/analytics/store.ts';

const ENV: Env = { ALLOWED_ORIGINS: '', SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SECRET_KEY: 'k', ADMIN_USER_IDS: '' };

describe('keepAlive', () => {
  it('touches the database once per scheduled run', async () => {
    let pings = 0;
    const store = { ...memoryStore(), ping: async () => void pings++ };
    const handler = scheduledHandler({ keepAlive: () => store, github: async () => undefined });
    const context = createExecutionContext();
    await handler(createScheduledController({ cron: '0 3 * * *' }), ENV, context);
    await waitOnExecutionContext(context);
    expect(pings).toBe(1);
  });

  it('reports a failed ping without throwing', async () => {
    const logged: unknown[] = [];
    const store = { ...memoryStore(), ping: async () => Promise.reject(new Error('paused')) };
    await expect(keepAlive(store, (message) => logged.push(message))).resolves.toBe(false);
    expect(String(logged[0])).toContain('paused');
  });

  it('pings Supabase with the lightest possible read', async () => {
    const calls: string[] = [];
    const fetcher: typeof fetch = async (input) => (calls.push(String(input)), Response.json([]));
    await supabaseStore({ url: ENV.SUPABASE_URL, key: 'k' }, fetcher).ping();
    expect(calls).toEqual(['https://demo.supabase.co/rest/v1/visits?select=id&limit=1']);
  });
});
