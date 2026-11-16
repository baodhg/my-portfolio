import { sign } from 'hono/jwt';
import type { HonoJsonWebKey } from 'hono/utils/jwt/jws';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { analyticsModule } from '../src/modules/analytics/module.ts';
import { memoryStore, supabaseStore, type Stats } from '../src/modules/analytics/store.ts';
import type { VisitRow } from '../src/modules/analytics/visit.ts';

const OWNER = crypto.randomUUID();
const STRANGER = crypto.randomUUID();
const SUPABASE_URL = 'https://demo.supabase.co';
const ENV: Env = {
  ALLOWED_ORIGINS: 'https://baodhg.id.vn',
  SUPABASE_URL,
  SUPABASE_SECRET_KEY: 'test',
  ADMIN_USER_IDS: `${OWNER}, someone-else`,
};
const STATS: Stats = { days: [], sources: [], links: [], countries: [], projects: [], events: [] };

let privateJwk: HonoJsonWebKey;
let publicJwk: HonoJsonWebKey;

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const marks = { kid: 'test-key', alg: 'ES256', use: 'sig' };
  privateJwk = { ...((await crypto.subtle.exportKey('jwk', pair.privateKey)) as HonoJsonWebKey), ...marks };
  publicJwk = { ...((await crypto.subtle.exportKey('jwk', pair.publicKey)) as HonoJsonWebKey), ...marks };
});

async function token(sub: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub, aud: 'authenticated', iss: `${SUPABASE_URL}/auth/v1`, iat: now, exp: now + 600, role: 'authenticated', ...overrides };
  return sign(payload, privateJwk, 'ES256');
}

function setup() {
  const store = memoryStore({ stats: STATS });
  const app = createApp([analyticsModule(() => store, { cache: null, adminKeys: () => [publicJwk] })]);
  return { app, store };
}

function get(app: ReturnType<typeof createApp>, path: string, bearer?: string) {
  return app.request(path, { headers: bearer ? { authorization: `Bearer ${bearer}` } : {} }, ENV);
}

const visitRow = (id: string): VisitRow => ({ id, visitor_id: crypto.randomUUID(), ip: '113.161.1.2', country: 'VN' }) as VisitRow;

describe('admin API', () => {
  it('turns away a request without a token', async () => {
    const { app } = setup();
    expect((await get(app, '/v1/analytics/admin/visits')).status).toBe(401);
  });

  it('turns away a token that does not verify', async () => {
    const { app } = setup();
    expect((await get(app, '/v1/analytics/admin/visits', 'not.a.token')).status).toBe(401);
    const expired = await token(OWNER, { exp: Math.floor(Date.now() / 1000) - 60 });
    expect((await get(app, '/v1/analytics/admin/visits', expired)).status).toBe(401);
    const foreign = await token(OWNER, { iss: 'https://other.supabase.co/auth/v1' });
    expect((await get(app, '/v1/analytics/admin/visits', foreign)).status).toBe(401);
  });

  it('forbids a signed-in user who is not the owner', async () => {
    const { app } = setup();
    expect((await get(app, '/v1/analytics/admin/visits', await token(STRANGER))).status).toBe(403);
  });

  it('shows the owner every visit with its address, newest first', async () => {
    const { app, store } = setup();
    const older = visitRow(crypto.randomUUID());
    const newer = visitRow(crypto.randomUUID());
    await store.saveVisit(older);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await store.saveVisit(newer);
    const response = await get(app, '/v1/analytics/admin/visits?limit=1', await token(OWNER));
    expect(response.status).toBe(200);
    const page = await response.json<{ visits: (VisitRow & { started_at: string })[]; next: string | null }>();
    expect(page.visits.map((visit) => visit.id)).toEqual([newer.id]);
    expect(page.visits[0]?.ip).toBe('113.161.1.2');
    expect(page.next).toBe(page.visits[0]?.started_at);
    const rest = await (await get(app, `/v1/analytics/admin/visits?limit=1&before=${encodeURIComponent(page.next ?? '')}`, await token(OWNER))).json<{ visits: VisitRow[] }>();
    expect(rest.visits.map((visit) => visit.id)).toEqual([older.id]);
  });

  it('lists the events of one visit', async () => {
    const { app, store } = setup();
    const visit = visitRow(crypto.randomUUID());
    await store.saveVisit(visit);
    await store.saveEvents([{ visit_id: visit.id, name: 'view', at: '2026-11-16T03:00:00.000Z', props: {} }]);
    const response = await get(app, `/v1/analytics/admin/visits/${visit.id}/events`, await token(OWNER));
    expect(await response.json()).toEqual({ events: [{ visit_id: visit.id, name: 'view', at: '2026-11-16T03:00:00.000Z', props: {} }] });
    expect((await get(app, '/v1/analytics/admin/visits/abc,or(1)/events', await token(OWNER))).status).toBe(400);
  });

  it('reports stats for a date range and rejects a broken one', async () => {
    const { app } = setup();
    const owner = await token(OWNER);
    const ok = await get(app, '/v1/analytics/admin/stats?from=2026-11-01&to=2026-11-17', owner);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual(STATS);
    expect((await get(app, '/v1/analytics/admin/stats?from=yesterday', owner)).status).toBe(400);
    expect((await get(app, '/v1/analytics/admin/stats?from=2026-11-17&to=2026-11-01', owner)).status).toBe(400);
  });

  it('lets the site ask for admin data from the browser', async () => {
    const { app } = setup();
    const response = await app.request(
      '/v1/analytics/admin/visits',
      { method: 'OPTIONS', headers: { origin: 'https://baodhg.id.vn', 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } },
      ENV,
    );
    expect(response.headers.get('access-control-allow-origin')).toBe('https://baodhg.id.vn');
    expect(response.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('authorization');
  });
});

describe('supabaseStore admin reads', () => {
  it('pages visits newest first and asks for stats over RPC', async () => {
    const calls: { url: string; method: string; body: unknown }[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : null });
      return Response.json(String(input).includes('rpc') ? STATS : []);
    };
    const store = supabaseStore({ url: SUPABASE_URL, key: 'k' }, fetcher);
    await store.listVisits({ before: '2026-11-16T03:00:00.000Z', limit: 20 });
    await store.visitEvents('abc');
    await store.stats('2026-11-01T00:00:00.000Z', '2026-11-17T00:00:00.000Z');
    expect(calls).toEqual([
      { url: `${SUPABASE_URL}/rest/v1/visits?select=*&order=started_at.desc&limit=20&started_at=lt.2026-11-16T03%3A00%3A00.000Z`, method: 'GET', body: null },
      { url: `${SUPABASE_URL}/rest/v1/events?select=visit_id,name,at,props&visit_id=eq.abc&order=at.asc,id.asc`, method: 'GET', body: null },
      { url: `${SUPABASE_URL}/rest/v1/rpc/analytics_stats`, method: 'POST', body: { range_from: '2026-11-01T00:00:00.000Z', range_to: '2026-11-17T00:00:00.000Z' } },
    ]);
  });
});
