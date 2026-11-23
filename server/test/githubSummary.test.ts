import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { githubModule } from '../src/modules/github/module.ts';
import { followerEvents, refreshGithub, type GithubRecord } from '../src/modules/github/refresh.ts';
import { buildSnapshot, type PublicProfile, type YearCalendar } from '../src/modules/github/snapshot.ts';
import { githubMemoryStore } from '../src/modules/github/store.ts';
import aggregate from './fixtures/github/aggregate.json';
import calendars from './fixtures/github/calendars.json';
import profile from './fixtures/github/profile.json';

const ENV: Env = { ALLOWED_ORIGINS: '', SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SECRET_KEY: 'k', ADMIN_USER_IDS: '' };

const RECORD: GithubRecord = {
  takenAt: '2026-11-23T05:00:00.000Z',
  snapshot: buildSnapshot({ profile: profile as PublicProfile, calendars: calendars as YearCalendar[], aggregate, today: '2026-11-23' }),
  recent: {
    commits: [{ sha: '7a4bc8a', repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', at: '2026-11-21T13:27:35.000Z', message: 'fix(core): look up past history before saving the record' }],
    stars: [{ repo: 'FLOW', at: '2026-11-06T10:00:00Z' }],
    merged: [{ repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', number: 333, title: 'carry past history into new records', at: '2026-11-21T13:41:31Z' }],
    followers: [{ at: '2026-11-22T05:00:00.000Z', total: 5, gained: 1 }],
  },
};

function keysDeep(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([key, item]) => [key, ...keysDeep(item)]);
  return [];
}

async function get(record: unknown, cache: Cache | null = null): Promise<Response> {
  const store = githubMemoryStore();
  if (record) await store.saveSnapshot(record);
  return createApp([githubModule(() => store, { cache })]).request('https://api.baodhg.id.vn/v1/github/summary', {}, ENV);
}

describe('GET /v1/github/summary', () => {
  it('answers 503 until the first snapshot exists', async () => {
    const response = await get(null);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'no_snapshot' });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('serves the snapshot publicly with a ten minute cache', async () => {
    const response = await get(RECORD);
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('cache-control')).toBe('public, max-age=600');
    const body = await response.json<Record<string, any>>();
    expect(body.totals.contributions).toBe(27_798);
    expect(body.syncedAt).toBe(RECORD.takenAt);
    expect(body.weeks[0][0]).toEqual({ date: '2025-07-06', count: expect.any(Number), level: expect.any(Number) });
  });

  it('lists notifications newest first across stars, merges and followers', async () => {
    const body = await (await get(RECORD)).json<{ notifications: { kind: string; at: string }[] }>();
    expect(body.notifications.map((n) => n.kind)).toEqual(['follower', 'merged', 'star']);
    expect(body.notifications[1]).toEqual({ kind: 'merged', at: '2026-11-21T13:41:31Z', repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', number: 333, title: 'carry past history into new records' });
  });

  it('only ever sends fields from the fixed list', async () => {
    const leaky = structuredClone(RECORD) as GithubRecord & Record<string, unknown>;
    leaky.token = 'ghp_secret';
    (leaky.snapshot.totals as Record<string, unknown>).privateRepoNames = ['acme/secret'];
    (leaky.recent.commits[0] as unknown as Record<string, unknown>).author = 'someone@example.com';
    const body = await (await get(leaky)).json();
    const text = JSON.stringify(body);
    expect(text).not.toMatch(/ghp_secret|acme\/secret|someone@example\.com/);
    const allowed = new Set(['login', 'createdAt', 'syncedAt', 'today', 'totals', 'contributions', 'activeDays', 'days', 'commits', 'nonMergeCommits', 'pullRequests', 'merged', 'issues', 'reviews', 'stars', 'followers', 'repositories', 'repositoriesTouched', 'rank', 'level', 'percentile', 'trophies', 'name', 'value', 'tier', 'step', 'of', 'streak', 'current', 'longest', 'length', 'from', 'to', 'lastActive', 'busiest', 'date', 'count', 'weekdays', 'hours', 'languages', 'color', 'share', 'dormant', 'weeks', 'notifications', 'kind', 'at', 'repo', 'number', 'title', 'total', 'gained', 'sha', 'message', 'sources', 'calendar', 'aggregateSyncedAt', 'loc', 'written', 'additions', 'deletions', 'week', 'codebase', 'code', 'files']);
    expect(keysDeep(body).filter((key) => !allowed.has(key))).toEqual([]);
  });

  it('asks the store once while the cached copy is fresh', async () => {
    let asked = 0;
    const store = githubMemoryStore();
    await store.saveSnapshot(RECORD);
    const counting = { ...store, recentSnapshots: async (limit: number) => (asked++, store.recentSnapshots(limit)) };
    const cache = await caches.open(`github-${crypto.randomUUID()}`);
    const app = createApp([githubModule(() => counting, { cache })]);
    await app.request('https://api.baodhg.id.vn/v1/github/summary', {}, ENV);
    await app.request(`https://api.baodhg.id.vn/v1/github/summary?fresh=${crypto.randomUUID()}`, {}, ENV);
    expect(asked).toBe(1);
  });
});

describe('followerEvents', () => {
  const current = (followers: number): GithubRecord => ({ ...structuredClone(RECORD), takenAt: '2026-11-23T06:00:00.000Z', snapshot: { ...structuredClone(RECORD.snapshot), totals: { ...RECORD.snapshot.totals, followers } } });

  it('adds nothing on the very first snapshot', () => {
    expect(followerEvents(undefined, current(5))).toEqual([]);
  });

  it('adds nothing when followers drop, but keeps earlier gains', () => {
    expect(followerEvents({ ...RECORD, snapshot: { ...RECORD.snapshot, totals: { ...RECORD.snapshot.totals, followers: 6 } } }, current(5))).toEqual(RECORD.recent.followers);
  });
});

describe('HEAD /v1/github/summary', () => {
  it('answers like GET', async () => {
    const store = githubMemoryStore();
    await store.saveSnapshot(RECORD);
    const response = await createApp([githubModule(() => store, { cache: null })]).request('https://api.baodhg.id.vn/v1/github/summary', { method: 'HEAD' }, ENV);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=600');
  });
});

describe('follower notifications', () => {
  it('records a gain against the previous snapshot and keeps earlier ones', async () => {
    const store = githubMemoryStore();
    const previous = structuredClone(RECORD);
    previous.snapshot.totals.followers = 4;
    previous.recent.followers = [{ at: '2026-11-01T00:00:00.000Z', total: 4, gained: 2 }];
    await store.saveSnapshot(previous);
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/search/commits')) return Response.json({ total_count: 0, items: [] });
      const body = String(init?.body);
      if (body.includes('contributionCalendar')) return Response.json({ data: { user: { y2026: { totalPullRequestReviewContributions: 0, contributionCalendar: { weeks: [] } } } } });
      return Response.json({ data: { user: { login: 'baodhg', createdAt: '2023-06-13T07:15:58Z', followers: { totalCount: 5 }, repositories: { totalCount: 0, nodes: [] }, pullRequests: { totalCount: 0 }, merged: { totalCount: 0 }, issues: { totalCount: 0 }, contributionsCollection: { contributionYears: [2026] } }, mergedPullRequests: { nodes: [] } } });
    }) as typeof fetch;
    await refreshGithub({ token: 't', login: 'baodhg', store, fetcher, now: new Date('2026-11-23T06:00:00Z') });
    const saved = store.snapshots[0] as GithubRecord;
    expect(saved.recent.followers).toEqual([{ at: '2026-11-23T06:00:00.000Z', total: 5, gained: 1 }, { at: '2026-11-01T00:00:00.000Z', total: 4, gained: 2 }]);
  });
});
