import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { alignLocWeeks, parseAggregate } from '../src/modules/github/ingest.ts';
import { githubModule } from '../src/modules/github/module.ts';
import { githubMemoryStore } from '../src/modules/github/store.ts';
import aggregate from './fixtures/github/aggregate.json';

const ENV: Env = { ALLOWED_ORIGINS: '', SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SECRET_KEY: 'k', ADMIN_USER_IDS: '', STATS_INGEST_TOKEN: 'ingest-secret-token' };
const BODY = {
  ...aggregate,
  loc: {
    written: { additions: 1_928_254, deletions: 530_194, commits: 9_417, weeks: [{ week: '2025-06-29', additions: 5, deletions: 1 }, { week: '2025-07-06', additions: 100, deletions: 20 }] },
    codebase: { repositories: 40, code: 829_287, languages: [{ name: 'TypeScript', code: 500_000, files: 4_000 }] },
  },
};

async function post(body: unknown, token = 'ingest-secret-token', raw?: string): Promise<Response> {
  const store = githubMemoryStore();
  const app = createApp([githubModule(() => store, { cache: null })]);
  return app.request('/v1/github/loc', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: raw ?? JSON.stringify(body) }, ENV);
}

describe('POST /v1/github/loc', () => {
  it('refuses a wrong or missing token', async () => {
    expect((await post(BODY, 'nope')).status).toBe(401);
    const store = githubMemoryStore();
    const app = createApp([githubModule(() => store, { cache: null })]);
    expect((await app.request('/v1/github/loc', { method: 'POST', body: JSON.stringify(BODY) }, ENV)).status).toBe(401);
    expect((await app.request('/v1/github/loc', { method: 'POST', headers: { authorization: 'Bearer x' }, body: '{}' }, { ...ENV, STATS_INGEST_TOKEN: undefined })).status).toBe(401);
  });

  it('refuses a body over 64 KB', async () => {
    expect((await post(null, undefined, 'x'.repeat(64 * 1024 + 1))).status).toBe(413);
  });

  it('refuses a body with the wrong shape', async () => {
    expect((await post({ ...BODY, hours: [1, 2, 3] })).status).toBe(400);
    expect((await post({ ...BODY, loc: { written: { additions: 'many' } } })).status).toBe(400);
    expect((await post(null, undefined, 'not json')).status).toBe(400);
  });

  it('stores a good aggregate and keeps only known fields', async () => {
    const store = githubMemoryStore();
    const app = createApp([githubModule(() => store, { cache: null })]);
    const response = await app.request('/v1/github/loc', { method: 'POST', headers: { authorization: 'Bearer ingest-secret-token' }, body: JSON.stringify({ ...BODY, repoNames: ['acme/secret'] }) }, ENV);
    expect(response.status).toBe(204);
    const saved = await store.latestAggregate();
    expect(saved?.commits).toBe(17_484);
    expect(saved?.loc.written.additions).toBe(1_928_254);
    expect(JSON.stringify(saved)).not.toContain('acme/secret');
  });
});

describe('parseAggregate and alignLocWeeks', () => {
  it('rejects languages without a share', () => {
    expect(parseAggregate({ ...BODY, languages: [{ name: 'Go' }] })).toBeNull();
  });

  it('puts lines of code onto the calendar weeks and folds earlier weeks away', () => {
    const weeks = alignLocWeeks([{ week: '2025-06-29', additions: 5, deletions: 1 }, { week: '2025-07-06', additions: 100, deletions: 20 }, { week: '2025-07-20', additions: 7, deletions: 0 }], ['2025-07-06', '2025-07-13', '2025-07-20']);
    expect(weeks).toEqual([{ week: '2025-07-06', additions: 100, deletions: 20 }, { week: '2025-07-13', additions: 0, deletions: 0 }, { week: '2025-07-20', additions: 7, deletions: 0 }]);
  });
});

describe('refresh with the private aggregate', () => {
  it('merges totals and lines of code onto the calendar weeks, and publishes them', async () => {
    const { refreshGithub } = await import('../src/modules/github/refresh.ts');
    const { publicGithub } = await import('../src/modules/github/summary.ts');
    const calendars = (await import('./fixtures/github/calendars.json')).default as { year: number; weeks: unknown[] }[];
    const store = githubMemoryStore();
    const parsed = parseAggregate({ ...BODY, loc: { ...BODY.loc, written: { ...BODY.loc.written, weeks: [{ week: '2025-06-29', additions: 5, deletions: 1 }, { week: '2025-07-06', additions: 100, deletions: 20 }] } } });
    expect(parsed).not.toBeNull();
    if (parsed) await store.saveAggregate(parsed);
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/search/commits')) return Response.json({ total_count: 1625, items: [] });
      if (String(init?.body).includes('contributionCalendar')) return Response.json({ data: { user: Object.fromEntries(calendars.map((year) => [`y${year.year}`, { totalPullRequestReviewContributions: 0, contributionCalendar: { weeks: year.weeks } }])) } });
      return Response.json({ data: { user: { login: 'baodhg', createdAt: '2023-06-13T07:15:58Z', followers: { totalCount: 5 }, repositories: { totalCount: 8, nodes: [] }, pullRequests: { totalCount: 625 }, merged: { totalCount: 576 }, issues: { totalCount: 484 }, contributionsCollection: { contributionYears: [2023, 2024, 2025, 2026] } }, mergedPullRequests: { nodes: [] } } });
    }) as typeof fetch;
    expect(await refreshGithub({ token: 't', login: 'baodhg', store, fetcher, aggregate: () => store.latestAggregate(), now: new Date('2026-11-23T05:00:00Z') })).toBe(true);
    const record = (await store.recentSnapshots(1))[0] as Parameters<typeof publicGithub>[0];
    expect(record.snapshot.totals.commits).toBe(17_484);
    expect(record.loc?.written.weeks[0]).toEqual({ week: '2025-07-06', additions: 100, deletions: 20 });
    expect(record.loc?.written.weeks).toHaveLength(record.snapshot.weeks.length);
    const published = publicGithub(record);
    expect(published.loc?.written.additions).toBe(1_928_254);
    expect(published.loc?.codebase.code).toBe(829_287);
  });
});
