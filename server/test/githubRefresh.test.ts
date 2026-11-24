import { createExecutionContext, createScheduledController, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env.ts';
import { scheduledHandler } from '../src/keepAlive.ts';
import { memoryStore } from '../src/modules/analytics/store.ts';
import { refreshGithub, vietnamDate, type GithubRecord } from '../src/modules/github/refresh.ts';
import { githubMemoryStore } from '../src/modules/github/store.ts';
import calendarsFixture from './fixtures/github/calendars.json';

const ENV: Env = { ALLOWED_ORIGINS: '', SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SECRET_KEY: 'k', ADMIN_USER_IDS: '', GITHUB_TOKEN: 'github_pat_x' };
const NOW = new Date('2026-11-23T05:00:00Z');

const profileResponse = {
  data: {
    user: {
      login: 'baodhg',
      createdAt: '2023-06-13T07:15:58Z',
      followers: { totalCount: 5 },
      repositories: {
        totalCount: 8,
        nodes: [
          { name: 'FLOW', isPrivate: false, stargazerCount: 6, stargazers: { edges: [{ starredAt: '2026-11-06T10:00:00Z' }, { starredAt: '2026-10-01T10:00:00Z' }] } },
          { name: 'portfolio', isPrivate: false, stargazerCount: 3, stargazers: { edges: [{ starredAt: '2026-09-01T10:00:00Z' }] } },
          { name: 'secret-lab', isPrivate: true, stargazerCount: 100, stargazers: { edges: [{ starredAt: '2026-11-22T10:00:00Z' }] } },
        ],
      },
      pullRequests: { totalCount: 625 },
      merged: { totalCount: 576 },
      issues: { totalCount: 484 },
      contributionsCollection: { contributionYears: [2026, 2025, 2024, 2023] },
    },
    mergedPullRequests: {
      nodes: [
        { title: 'carry past history into new records', number: 333, mergedAt: '2026-11-21T13:41:31Z', repository: { nameWithOwner: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', isPrivate: false } },
        { title: 'internal thing', number: 9, mergedAt: '2026-11-22T13:41:31Z', repository: { nameWithOwner: 'acme/private', isPrivate: true } },
      ],
    },
  },
};

const years = calendarsFixture as { year: number; weeks: unknown[] }[];
const calendarResponse = {
  data: { user: Object.fromEntries(years.map((year) => [`y${year.year}`, { totalPullRequestReviewContributions: year.year === 2026 ? 14 : 0, contributionCalendar: { weeks: year.weeks } }])) },
};

const commitResponse = {
  total_count: 1625,
  items: [
    { sha: '7a4bc8a1c0ffee', commit: { message: 'fix(core): look up past history before saving the record\n\nlong body', author: { date: '2026-11-21T20:27:35.000+07:00' } }, repository: { full_name: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', private: false } },
    { sha: 'deadbeef00', commit: { message: 'private work', author: { date: '2026-11-22T10:00:00Z' } }, repository: { full_name: 'acme/private', private: true } },
  ],
};

function github(overrides: { status?: number; errors?: boolean; calendar?: unknown; commits?: unknown; profile?: unknown } = {}): { fetcher: typeof fetch; requests: { url: string; body: string; headers: Headers }[] } {
  const requests: { url: string; body: string; headers: Headers }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), body = String(init?.body ?? '');
    requests.push({ url, body, headers: new Headers(init?.headers) });
    if (overrides.status) return new Response('{"message":"API rate limit exceeded"}', { status: overrides.status });
    if (url.includes('/search/commits')) return Response.json(overrides.commits ?? commitResponse);
    if (overrides.errors) return Response.json({ errors: [{ message: 'Something went wrong' }] });
    return Response.json(body.includes('contributionCalendar') ? (overrides.calendar ?? calendarResponse) : (overrides.profile ?? profileResponse));
  }) as typeof fetch;
  return { fetcher, requests };
}

describe('refreshGithub refuses partial data', () => {
  async function refuse(overrides: Parameters<typeof github>[0]): Promise<{ saved: unknown[]; logged: string }> {
    const store = githubMemoryStore();
    const logged: string[] = [];
    const ok = await refreshGithub({ token: 't', login: 'baodhg', store, fetcher: github(overrides).fetcher, now: NOW, log: (line) => logged.push(line) });
    expect(ok).toBe(false);
    return { saved: store.snapshots, logged: logged.join('\n') };
  }

  it('when a requested year comes back without its calendar', async () => {
    const { y2023: _dropped, ...rest } = calendarResponse.data.user;
    const { saved, logged } = await refuse({ calendar: { data: { user: rest } } });
    expect(saved).toEqual([]);
    expect(logged).toMatch(/3 of 4 years/);
  });

  it('when the calendar user is missing entirely', async () => {
    const { saved } = await refuse({ calendar: { data: { user: null } } });
    expect(saved).toEqual([]);
  });

  it('when the commit search is incomplete', async () => {
    const { saved, logged } = await refuse({ commits: { ...commitResponse, incomplete_results: true } });
    expect(saved).toEqual([]);
    expect(logged).toMatch(/incomplete/);
  });

  it('when GitHub answers 429', async () => {
    const { saved, logged } = await refuse({ status: 429 });
    expect(saved).toEqual([]);
    expect(logged).toMatch(/429/);
  });
});

describe('refreshGithub asks GitHub for public data only', () => {
  it('scopes every query to public repositories', async () => {
    const { fetcher, requests } = github();
    await refreshGithub({ token: 't', login: 'baodhg', store: githubMemoryStore(), fetcher, now: NOW });
    const profile = JSON.parse(requests.find((request) => request.body.includes('followers'))?.body ?? '{}');
    expect(profile.query).toContain('privacy: PUBLIC');
    expect(profile.variables.merged).toContain('is:public');
    const search = new URL(requests.find((request) => request.url.includes('/search/commits'))?.url ?? 'https://x');
    expect(search.searchParams.get('q')).toBe('author:baodhg is:public');
  });

  it('lists the newest merges by merge time, not by last update', async () => {
    const store = githubMemoryStore();
    const profile = structuredClone(profileResponse);
    profile.data.mergedPullRequests.nodes = [
      { title: 'old but recently commented', number: 1, mergedAt: '2025-01-01T00:00:00Z', repository: { nameWithOwner: 'a/b', isPrivate: false } },
      { title: 'merged today', number: 2, mergedAt: '2026-11-23T01:00:00Z', repository: { nameWithOwner: 'a/b', isPrivate: false } },
    ];
    await refreshGithub({ token: 't', login: 'baodhg', store, fetcher: github({ profile }).fetcher, now: NOW });
    expect((store.snapshots[0] as GithubRecord).recent.merged.map((merge) => merge.number)).toEqual([2, 1]);
  });
});

describe('refreshGithub', () => {
  it('saves an all-time snapshot with only public recent activity', async () => {
    const store = githubMemoryStore();
    const { fetcher, requests } = github();
    expect(await refreshGithub({ token: 'github_pat_x', login: 'baodhg', store, fetcher, now: NOW })).toBe(true);
    const saved = store.snapshots[0] as GithubRecord;
    expect(saved.snapshot.totals).toMatchObject({ contributions: 27_798, commits: 1_625, pullRequests: 625, reviews: 14, stars: 9, followers: 5 });
    expect(saved.snapshot.today).toBe('2026-11-23');
    expect(saved.takenAt).toBe(NOW.toISOString());
    expect(saved.recent.commits).toEqual([{ sha: '7a4bc8a', repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', at: '2026-11-21T13:27:35.000Z', message: 'fix(core): look up past history before saving the record' }]);
    expect(saved.recent.stars).toEqual([{ repo: 'FLOW', at: '2026-11-06T10:00:00Z' }, { repo: 'FLOW', at: '2026-10-01T10:00:00Z' }, { repo: 'portfolio', at: '2026-09-01T10:00:00Z' }]);
    expect(saved.recent.merged).toEqual([{ repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', number: 333, title: 'carry past history into new records', at: '2026-11-21T13:41:31Z' }]);
    expect(JSON.stringify(saved)).not.toMatch(/secret-lab|acme\/private|private work|internal thing/);
    expect(requests.every((request) => request.headers.get('authorization') === 'Bearer github_pat_x' && request.headers.get('user-agent'))).toBe(true);
    const calendarQuery = requests.find((request) => request.body.includes('contributionCalendar'))?.body ?? '';
    expect(calendarQuery).toContain('y2023: contributionsCollection(from: \\"2023-01-01T00:00:00Z\\", to: \\"2023-12-31T23:59:59Z\\")');
  });

  it('keeps the previous snapshot when GitHub rate limits the job', async () => {
    const store = githubMemoryStore();
    await store.saveSnapshot({ previous: true });
    const logged: string[] = [];
    const { fetcher } = github({ status: 403 });
    expect(await refreshGithub({ token: 't', login: 'baodhg', store, fetcher, now: NOW, log: (line) => logged.push(line) })).toBe(false);
    expect(store.snapshots).toEqual([{ previous: true }]);
    expect(logged.join('\n')).toMatch(/403/);
  });

  it('treats GraphQL errors as a failure instead of saving a hollow snapshot', async () => {
    const store = githubMemoryStore();
    const logged: string[] = [];
    expect(await refreshGithub({ token: 't', login: 'baodhg', store, fetcher: github({ errors: true }).fetcher, now: NOW, log: (line) => logged.push(line) })).toBe(false);
    expect(store.snapshots).toEqual([]);
    expect(logged.join('\n')).toContain('Something went wrong');
  });

  it('skips quietly when no token is configured', async () => {
    const logged: string[] = [];
    expect(await refreshGithub({ token: undefined, login: 'baodhg', store: githubMemoryStore(), fetcher: github().fetcher, now: NOW, log: (line) => logged.push(line) })).toBe(false);
    expect(logged).toEqual(['github refresh skipped: GITHUB_TOKEN is not set']);
  });

  it('uses the Vietnam calendar day', () => {
    expect(vietnamDate(new Date('2026-11-23T16:59:00Z'))).toBe('2026-11-23');
    expect(vietnamDate(new Date('2026-11-23T17:00:00Z'))).toBe('2026-11-24');
  });
});

describe('scheduled jobs', () => {
  async function run(cron: string): Promise<{ pings: number; refreshes: number }> {
    const counts = { pings: 0, refreshes: 0 };
    const handler = scheduledHandler({ keepAlive: () => ({ ...memoryStore(), ping: async () => void counts.pings++ }), github: async () => void counts.refreshes++ });
    const context = createExecutionContext();
    await handler(createScheduledController({ cron }), ENV, context);
    await waitOnExecutionContext(context);
    return counts;
  }

  it('refreshes GitHub every hour', async () => {
    expect(await run('0 * * * *')).toEqual({ pings: 0, refreshes: 1 });
  });

  it('still pings the database at 03:00', async () => {
    expect(await run('0 3 * * *')).toEqual({ pings: 1, refreshes: 0 });
  });
});

describe('organisation token policies', () => {
  it('keeps going when only an organisation refuses the token and the data is otherwise complete', async () => {
    const store = githubMemoryStore();
    const logged: string[] = [];
    const policy = "The 'netverse3d' organization forbids access via a fine-grained personal access tokens if the token's lifetime is greater than 366 days.";
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/search/commits')) return Response.json(commitResponse);
      const body = String(init?.body ?? '');
      if (body.includes('contributionCalendar')) return Response.json(calendarResponse);
      return Response.json({ ...profileResponse, errors: [{ type: 'FORBIDDEN', message: policy }] });
    }) as typeof fetch;
    expect(await refreshGithub({ token: 't', login: 'baodhg', store, fetcher, now: NOW, log: (line) => logged.push(line) })).toBe(true);
    expect((store.snapshots[0] as GithubRecord).snapshot.totals.contributions).toBe(27_798);
    expect(logged.join('\n')).toContain('netverse3d');
  });

  it('skips repositories and stars that come back null because an organisation hides them', async () => {
    const store = githubMemoryStore();
    const hidden = structuredClone(profileResponse) as unknown as { data: { user: { repositories: { nodes: unknown[] } } } };
    hidden.data.user.repositories.nodes.push(null, { name: 'x', isPrivate: false, stargazerCount: 1, stargazers: { edges: [null, { starredAt: '2026-11-20T00:00:00Z' }] } });
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/search/commits')) return Response.json(commitResponse);
      if (String(init?.body ?? '').includes('contributionCalendar')) return Response.json(calendarResponse);
      return Response.json({ ...hidden, errors: [{ type: 'FORBIDDEN', message: "The 'acme' organization forbids access via a fine-grained personal access tokens" }] });
    }) as typeof fetch;
    expect(await refreshGithub({ token: 't', login: 'baodhg', store, fetcher, now: NOW, log: () => {} })).toBe(true);
    expect((store.snapshots[0] as GithubRecord).snapshot.totals.stars).toBe(10);
  });

  it('still fails on any other GraphQL error', async () => {
    const store = githubMemoryStore();
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/search/commits')) return Response.json(commitResponse);
      if (String(init?.body ?? '').includes('contributionCalendar')) return Response.json(calendarResponse);
      return Response.json({ ...profileResponse, errors: [{ type: 'INTERNAL', message: 'Something went wrong' }] });
    }) as typeof fetch;
    expect(await refreshGithub({ token: 't', login: 'baodhg', store, fetcher, now: NOW, log: () => {} })).toBe(false);
  });
});
