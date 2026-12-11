import { sign } from 'hono/jwt';
import type { HonoJsonWebKey } from 'hono/utils/jwt/jws';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { flowModule } from '../src/modules/flow/module.ts';
import type { FlowRecord } from '../src/modules/flow/refresh.ts';
import { flowMemoryStore } from '../src/modules/flow/store.ts';

const OWNER = crypto.randomUUID();
const STRANGER = crypto.randomUUID();
const SUPABASE_URL = 'https://demo.supabase.co';
const ENV: Env = { ALLOWED_ORIGINS: 'https://baodhg.id.vn', SUPABASE_URL, SUPABASE_SECRET_KEY: 'test', ADMIN_USER_IDS: OWNER };

const RECORD: FlowRecord & { secret: string } = {
  takenAt: '2026-12-11T05:00:00.000Z',
  github: { stars: 2, forks: 1, openIssues: 3, releases: 25, latestRelease: 'v1.5.0', releasedAt: '2026-12-11T08:09:31Z', merged: 80, pushedAt: '2026-12-11T08:00:00Z', releaseDays: ['2026-12-10'] },
  flowStat: { since: '2026-11-12', until: '2026-12-11', installs: 3, agents: { codex: 30, claude: 10, grok: 2 }, skills: [{ skill: 'flow', sessions: 42, agents: { codex: 30, claude: 10, grok: 2 } }] },
  sources: { npm: 'live', github: 'live', flowStat: 'live' },
  secret: 'never shown',
};

let privateJwk: HonoJsonWebKey;
let publicJwk: HonoJsonWebKey;

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const marks = { kid: 'test-key', alg: 'ES256', use: 'sig' };
  privateJwk = { ...((await crypto.subtle.exportKey('jwk', pair.privateKey)) as HonoJsonWebKey), ...marks };
  publicJwk = { ...((await crypto.subtle.exportKey('jwk', pair.publicKey)) as HonoJsonWebKey), ...marks };
});

async function token(sub: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub, aud: 'authenticated', iss: `${SUPABASE_URL}/auth/v1`, iat: now, exp: now + 600, role: 'authenticated' }, privateJwk, 'ES256');
}

function setup() {
  const store = flowMemoryStore();
  const app = createApp([flowModule(() => store, { cache: null, adminKeys: () => [publicJwk] })]);
  return { app, store };
}

const send = (app: ReturnType<typeof createApp>, path: string, init: { method?: string; body?: unknown; bearer?: string } = {}) =>
  app.request(path, { method: init.method ?? 'GET', headers: { 'content-type': 'application/json', ...(init.bearer ? { authorization: `Bearer ${init.bearer}` } : {}) }, ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }) }, ENV);

const keysDeep = (value: unknown): string[] =>
  Array.isArray(value) ? value.flatMap(keysDeep) : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, inner]) => [key, ...keysDeep(inner)]) : [];

describe('GET /v1/flow/summary', () => {
  it('answers 503 until the first snapshot exists', async () => {
    const { app } = setup();
    expect((await send(app, '/v1/flow/summary')).status).toBe(503);
  });

  it('serves npm, GitHub, usage and the newest achievements with only fixed fields', async () => {
    const { app, store } = setup();
    await store.saveSnapshot(RECORD);
    await store.saveDownloads('flow-harness', [{ day: '2026-12-09', downloads: 3 }, { day: '2026-12-10', downloads: 7 }]);
    await store.addAchievement({ happened_on: '2026-12-11', project: 'flow', title: 'Released 1.5.0', metric: null, value: null, unit: null, link: 'https://github.com/baodhg/FLOW' });
    const response = await send(app, '/v1/flow/summary');
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('cache-control')).toBe('public, max-age=600');
    const body = await response.json<Record<string, any>>();
    expect(body.npm.total).toBe(10);
    expect(body.github.releases).toBe(25);
    expect(body.usage.skills[0]).toEqual({ skill: 'flow', sessions: 42, agents: { codex: 30, claude: 10, grok: 2 } });
    expect(body.usage.agents).toEqual({ codex: 30, claude: 10, grok: 2 });
    expect(body.github.releaseDays).toEqual(['2026-12-10']);
    expect(body.npm.days).toEqual([{ day: '2026-12-09', downloads: 3 }, { day: '2026-12-10', downloads: 7 }]);
    expect(body.npm.best).toEqual({ day: '2026-12-10', downloads: 7 });
    expect(body.achievements[0]).toMatchObject({ happenedOn: '2026-12-11', title: 'Released 1.5.0' });
    expect(keysDeep(body)).not.toContain('secret');
    expect(keysDeep(body)).not.toContain('id');
  });
});

describe('older snapshots', () => {
  it('still answer: agents come from the claude and codex fields, release days are empty', async () => {
    const { app, store } = setup();
    const old = { ...RECORD, github: { ...RECORD.github, releaseDays: undefined }, flowStat: { since: 'a', until: 'b', installs: 1, skills: [{ skill: 'flow', sessions: 5, claude: 2, codex: 3 }] } };
    await store.saveSnapshot(old);
    const body = await (await send(app, '/v1/flow/summary')).json<Record<string, any>>();
    expect(body.usage.skills[0].agents).toEqual({ codex: 3, claude: 2 });
    expect(body.usage.agents).toEqual({ codex: 3, claude: 2 });
    expect(body.github.releaseDays).toEqual([]);
    expect(body.npm.best).toBeNull();
  });
});

describe('/v1/flow/admin/achievements', () => {
  it('turns away a request without a token and a user who is not the owner', async () => {
    const { app } = setup();
    expect((await send(app, '/v1/flow/admin/achievements')).status).toBe(401);
    expect((await send(app, '/v1/flow/admin/achievements', { bearer: await token(STRANGER) })).status).toBe(403);
  });

  it('lets the owner add, change, list and remove an achievement', async () => {
    const { app } = setup();
    const owner = await token(OWNER);
    const created = await send(app, '/v1/flow/admin/achievements', { method: 'POST', bearer: owner, body: { happenedOn: '2026-12-11', project: 'flow', title: 'Input tokens down 60%', metric: 'input tokens', value: -60, unit: '%' } });
    expect(created.status).toBe(201);
    const { achievement } = await created.json<{ achievement: { id: string } }>();
    const changed = await send(app, `/v1/flow/admin/achievements/${achievement.id}`, { method: 'PATCH', bearer: owner, body: { title: 'Input tokens down 60% on M tasks' } });
    expect(changed.status).toBe(200);
    const list = await (await send(app, '/v1/flow/admin/achievements', { bearer: owner })).json<{ achievements: { title: string }[] }>();
    expect(list.achievements.map((a) => a.title)).toEqual(['Input tokens down 60% on M tasks']);
    expect((await send(app, `/v1/flow/admin/achievements/${achievement.id}`, { method: 'DELETE', bearer: owner })).status).toBe(204);
    expect((await send(app, `/v1/flow/admin/achievements/${achievement.id}`, { method: 'DELETE', bearer: owner })).status).toBe(404);
  });

  it('refuses a link that is not https, a bad date and an empty title', async () => {
    const { app } = setup();
    const owner = await token(OWNER);
    const base = { happenedOn: '2026-12-11', project: 'flow', title: 'x' };
    for (const body of [{ ...base, link: 'javascript:alert(1)' }, { ...base, happenedOn: '11/12/2026' }, { ...base, title: '' }, { ...base, project: 'Not Allowed' }, { ...base, value: 'many' }]) {
      expect((await send(app, '/v1/flow/admin/achievements', { method: 'POST', bearer: owner, body })).status).toBe(400);
    }
    expect((await send(app, '/v1/flow/admin/achievements/not-a-uuid', { method: 'PATCH', bearer: owner, body: { title: 'y' } })).status).toBe(400);
  });
});
