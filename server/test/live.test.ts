import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { analyticsModule } from '../src/modules/analytics/module.ts';
import { publicLive } from '../src/modules/analytics/live.ts';
import { memoryStore, supabaseStore, type Live } from '../src/modules/analytics/store.ts';

const ENV: Env = { ALLOWED_ORIGINS: 'https://baodhg.id.vn', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'test', ADMIN_USER_IDS: '' };
const LIVE: Live = {
  countries: [{ country: 'VN', views: 18 }, { country: 'US', views: 3 }],
  events: [{ name: 'project_open', country: 'VN', minutesAgo: 4, project: 'qizhub' }],
  visitors: 10,
  you: null,
};
const VIEWER = '6f1c2a4e-8b3d-4c1a-9e2f-0a1b2c3d4e5f';

function keysDeep(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([key, item]) => [key, ...keysDeep(item)]);
  return [];
}

describe('GET /v1/analytics/live', () => {
  it('serves the public feed with a 30 second cache and only fixed fields', async () => {
    const leaky = { ...LIVE, ip: '1.2.3.4', events: [{ ...LIVE.events[0], visit_id: 'x', city: 'Hanoi', user_agent: 'Mozilla' }] };
    const app = createApp([analyticsModule(() => memoryStore({ live: leaky as Live }), { cache: null })]);
    const response = await app.request('/v1/analytics/live', {}, ENV);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=30');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    const body = await response.json();
    expect(new Set(keysDeep(body))).toEqual(new Set(['countries', 'country', 'views', 'events', 'name', 'minutesAgo', 'project', 'visitors', 'you']));
    expect(body).toEqual(LIVE);
  });

  it('answers a viewer about themself only, with their country from the edge and no caching', async () => {
    let asked: string | null = 'unset';
    const store = { ...memoryStore({ live: { ...LIVE, you: { number: 11 } } }), live: async (viewer: string | null) => ((asked = viewer), { ...LIVE, you: { number: 11 } }) };
    const app = createApp([analyticsModule(() => store, { cache: null })]);
    const request = new Request(`https://api.baodhg.id.vn/v1/analytics/live?visitor=${VIEWER}`);
    Object.defineProperty(request, 'cf', { value: { country: 'VN', city: 'Hanoi' } });
    const response = await app.request(request, undefined, ENV);
    expect(asked).toBe(VIEWER);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await response.json<Live>()).you).toEqual({ number: 11, country: 'VN' });
  });

  it('ignores a visitor id that is not a UUID', async () => {
    let asked: string | null = 'unset';
    const store = { ...memoryStore({ live: LIVE }), live: async (viewer: string | null) => ((asked = viewer), LIVE) };
    await createApp([analyticsModule(() => store, { cache: null })]).request('/v1/analytics/live?visitor=1%20or%201=1', {}, ENV);
    expect(asked).toBeNull();
  });

  it('calls the live function over RPC', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fetcher: typeof fetch = async (input, init) => (calls.push({ url: String(input), body: JSON.parse(String(init?.body)) }), Response.json(LIVE));
    await supabaseStore({ url: 'https://demo.supabase.co', key: 'k' }, fetcher).live(VIEWER);
    expect(calls).toEqual([{ url: 'https://demo.supabase.co/rest/v1/rpc/analytics_live', body: { viewer: VIEWER } }]);
  });
});

describe('publicLive', () => {
  it('keeps FLOW as a public project id and still hides unknown ones', () => {
    const body = publicLive({ countries: [], visitors: 0, you: null, events: [{ name: 'project_open', country: 'VN', minutesAgo: 1, project: 'flow' }, { name: 'project_open', country: 'VN', minutesAgo: 2, project: 'secret-thing' }] });
    expect(body.events.map((event) => event.project)).toEqual(['flow', null]);
  });
});
