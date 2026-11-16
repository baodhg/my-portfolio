import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { analyticsModule } from '../src/modules/analytics/module.ts';
import { memoryStore, supabaseStore, type Summary } from '../src/modules/analytics/store.ts';

const ENV: Env = { ALLOWED_ORIGINS: 'https://baodhg.id.vn', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'test', ADMIN_USER_IDS: '' };

const SUMMARY: Summary = {
  views: 128,
  visitors: 77,
  since: '2026-11-16T03:00:00+00:00',
  countries: [
    { country: 'VN', views: 100 },
    { country: 'US', views: 28 },
  ],
};

function keysDeep(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([key, item]) => [key, ...keysDeep(item)]);
  return [];
}

describe('GET /v1/analytics/summary', () => {
  it('returns the public totals and top countries', async () => {
    const app = createApp([analyticsModule(() => memoryStore({ summary: SUMMARY }), { cache: null })]);
    const response = await app.request('/v1/analytics/summary', {}, ENV);
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    expect(await response.json()).toEqual(SUMMARY);
  });

  it('never passes along anything that could identify a visitor', async () => {
    const leaky = { ...SUMMARY, ip: '113.161.1.2', visitorId: 'x', countries: [{ country: 'VN', views: 1, ip: '1.1.1.1', userAgent: 'x' }] };
    const app = createApp([analyticsModule(() => memoryStore({ summary: leaky as Summary }), { cache: null })]);
    const body = await (await app.request('/v1/analytics/summary', {}, ENV)).json();
    expect(new Set(keysDeep(body))).toEqual(new Set(['views', 'visitors', 'since', 'countries', 'country']));
  });
});

describe('summary cache', () => {
  it('asks the database once while the cached copy is fresh', async () => {
    let asked = 0;
    const store = memoryStore({ summary: SUMMARY });
    const counting = { ...store, summary: async () => (asked++, SUMMARY) };
    const cache = await caches.open(`summary-${crypto.randomUUID()}`);
    const app = createApp([analyticsModule(() => counting, { cache })]);
    await app.request('https://api.baodhg.id.vn/v1/analytics/summary', {}, ENV);
    const second = await app.request('https://api.baodhg.id.vn/v1/analytics/summary', {}, ENV);
    expect(asked).toBe(1);
    expect(await second.json()).toEqual(SUMMARY);
    expect(second.headers.get('cache-control')).toBe('public, max-age=300');
    expect(second.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('cannot be bypassed with a query string or a HEAD request', async () => {
    let asked = 0;
    const counting = { ...memoryStore(), summary: async () => (asked++, SUMMARY) };
    const cache = await caches.open(`summary-${crypto.randomUUID()}`);
    const app = createApp([analyticsModule(() => counting, { cache })]);
    await app.request('https://api.baodhg.id.vn/v1/analytics/summary', {}, ENV);
    const busted = await app.request(`https://api.baodhg.id.vn/v1/analytics/summary?fresh=${crypto.randomUUID()}`, {}, ENV);
    const head = await app.request('https://api.baodhg.id.vn/v1/analytics/summary', { method: 'HEAD' }, ENV);
    expect(busted.status).toBe(200);
    expect(head.status).toBe(200);
    expect(asked).toBe(1);
  });
});

describe('supabaseStore.summary', () => {
  it('calls the summary function over RPC', async () => {
    const calls: string[] = [];
    const fetcher: typeof fetch = async (input) => {
      calls.push(String(input));
      return Response.json(SUMMARY);
    };
    const summary = await supabaseStore({ url: 'https://demo.supabase.co', key: 'k' }, fetcher).summary();
    expect(calls).toEqual(['https://demo.supabase.co/rest/v1/rpc/analytics_summary']);
    expect(summary).toEqual(SUMMARY);
  });
});
