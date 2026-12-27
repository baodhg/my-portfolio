import { createExecutionContext, createScheduledController, waitOnExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env.ts';
import { scheduledHandler } from '../src/keepAlive.ts';
import { memoryStore } from '../src/modules/analytics/store.ts';
import { NPM_FIRST_DAYS, refreshFlow, type FlowRecord } from '../src/modules/flow/refresh.ts';
import { flowMemoryStore } from '../src/modules/flow/store.ts';

const NOW = new Date('2026-12-11T05:00:00Z');
const ENV: Env = { ALLOWED_ORIGINS: '', SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SECRET_KEY: 'k', ADMIN_USER_IDS: '', GITHUB_TOKEN: 'github_pat_x' };

type Route = (url: URL, init?: RequestInit) => Response | Promise<Response>;

function fetcher(routes: Record<string, Route>, calls: string[] = []): typeof fetch {
  return async (input, init) => {
    const url = new URL(String(input));
    calls.push(`${url.host}${url.pathname}${url.search}`);
    const key = Object.keys(routes).find((prefix) => `${url.host}${url.pathname}`.startsWith(prefix));
    if (!key) return new Response('missing', { status: 404 });
    return routes[key]!(url, init);
  };
}

const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });

const healthy: Record<string, Route> = {
  'api.npmjs.org/downloads/range/': (url) => {
    const [from] = url.pathname.split('/').at(-2)!.split(':');
    return json({ package: 'flow-harness', downloads: [{ day: from, downloads: 4 }, { day: '2026-12-10', downloads: 7 }] });
  },
  'api.github.com/repos/baodhg/FLOW-Harness/releases': (url) =>
    url.searchParams.get('per_page') === '100'
      ? json([
          { tag_name: 'v1.5.0', published_at: '2026-12-11T08:09:31Z' },
          { tag_name: 'v1.4.1', published_at: '2026-12-10T18:30:00Z' },
          { tag_name: 'v1.4.0', published_at: '2026-12-10T09:00:00Z' },
          { tag_name: 'v0.1.0', published_at: '2026-08-01T09:00:00Z' },
          { tag_name: 'draft', published_at: null },
        ])
      : json([{ tag_name: 'v1.5.0', published_at: '2026-12-11T08:09:31Z' }], { link: '<https://api.github.com/repositories/1/releases?per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/releases?per_page=1&page=25>; rel="last"' }),
  'api.github.com/repos/baodhg/FLOW-Harness': () => json({ stargazers_count: 2, forks_count: 1, open_issues_count: 3, pushed_at: '2026-12-11T08:00:00Z', private: false }),
  'api.github.com/search/issues': () => json({ total_count: 80 }),
  'flow-stat.dhgb2k5.workers.dev/v1/summary': () =>
    json({
      since: '2026-11-12',
      until: '2026-12-11',
      installs: 3,
      agents: { codex: 35, claude: 14, grok: 2 },
      skills: [
        { skill: 'flow', sessions: 42, claude: 10, codex: 30, agents: { codex: 30, claude: 10, grok: 2 }, last: '2026-12-11' },
        { skill: 'flow-review', sessions: 9, claude: 4, codex: 5, last: '2026-12-10' },
      ],
    }),
};

describe('refreshFlow', () => {
  it('backfills 18 months of npm downloads the first time, then only the last week', async () => {
    const store = flowMemoryStore();
    const calls: string[] = [];
    await refreshFlow({ store, token: 'x', fetcher: fetcher(healthy, calls), now: NOW });
    const first = calls.find((call) => call.includes('npmjs'))!;
    expect(first).toContain(`/downloads/range/2025-06-14:2026-12-10/flow-harness`);
    expect(NPM_FIRST_DAYS).toBe(545);
    calls.length = 0;
    await refreshFlow({ store, token: 'x', fetcher: fetcher(healthy, calls), now: NOW });
    expect(calls.find((call) => call.includes('npmjs'))).toContain('/downloads/range/2026-12-03:2026-12-10/flow-harness');
    expect(store.downloads.get('2026-12-10')).toBe(7);
  });

  it('records the repository, release count and merged pull requests from GitHub with the token', async () => {
    const store = flowMemoryStore();
    const seen: (string | null)[] = [];
    const routes = { ...healthy, 'api.github.com/repos/baodhg/FLOW-Harness': ((_url, init) => {
      seen.push(new Headers(init?.headers).get('authorization'));
      return healthy['api.github.com/repos/baodhg/FLOW-Harness']!(_url, init);
    }) as Route };
    const record = (await refreshFlow({ store, token: 'github_pat_x', fetcher: fetcher(routes), now: NOW })) as FlowRecord;
    expect(record.github).toEqual({ stars: 2, forks: 1, openIssues: 3, releases: 25, latestRelease: 'v1.5.0', releasedAt: '2026-12-11T08:09:31Z', merged: 80, pushedAt: '2026-12-11T08:00:00Z', releaseDays: ['2026-12-10', '2026-12-11'] });
    expect(record.flowStat).toEqual({
      since: '2026-11-12',
      until: '2026-12-11',
      installs: 3,
      agents: { codex: 35, claude: 14, grok: 2 },
      skills: [
        { skill: 'flow', sessions: 42, agents: { codex: 30, claude: 10, grok: 2 } },
        { skill: 'flow-review', sessions: 9, agents: { claude: 4, codex: 5 } },
      ],
    });
    expect(record.sources).toEqual({ npm: 'live', github: 'live', flowStat: 'live' });
    expect(seen[0]).toBe('Bearer github_pat_x');
  });

  it('reads flow-stat through the service binding, because its public address answers 404 to another Worker', async () => {
    const publicCalls: string[] = [];
    const boundCalls: string[] = [];
    const unreachable = { ...healthy, 'flow-stat.dhgb2k5.workers.dev/v1/summary': () => new Response('error code: 1042', { status: 404 }) };
    const flowStat = { fetch: fetcher(healthy, boundCalls) };
    const record = (await refreshFlow({ store: flowMemoryStore(), token: 'x', fetcher: fetcher(unreachable, publicCalls), flowStat, now: NOW })) as FlowRecord;
    expect(record.sources).toEqual({ npm: 'live', github: 'live', flowStat: 'live' });
    expect(record.flowStat?.installs).toBe(3);
    expect(boundCalls).toEqual(['flow-stat.dhgb2k5.workers.dev/v1/summary?days=30']);
    expect(publicCalls.some((call) => call.startsWith('flow-stat'))).toBe(false);
  });

  it('counts the merged pull requests of the harness repository, not of the project that took its old name', async () => {
    const calls: string[] = [];
    await refreshFlow({ store: flowMemoryStore(), token: 'x', fetcher: fetcher(healthy, calls), now: NOW });
    const github = calls.filter((call) => call.startsWith('api.github.com')).map(decodeURIComponent);
    expect(github).toHaveLength(4);
    for (const call of github) expect(call).toMatch(/baodhg\/FLOW-Harness\b/);
  });

  it('keeps only sane agent names from flow-stat, at most twelve', async () => {
    const many = Object.fromEntries(Array.from({ length: 15 }, (_, index) => [`agent${index}`, 15 - index]));
    const routes = { ...healthy, 'flow-stat.dhgb2k5.workers.dev/v1/summary': () => json({ since: 'a', until: 'b', installs: 1, agents: { ...many, 'Bad Name': 99, '<script>': 5 }, skills: [{ skill: 'flow', sessions: 1, agents: { 'drop table': 1, gemini: 1 } }] }) };
    const record = (await refreshFlow({ store: flowMemoryStore(), token: 'x', fetcher: fetcher(routes), now: NOW })) as FlowRecord;
    expect(Object.keys(record.flowStat!.agents)).toHaveLength(12);
    expect(record.flowStat!.agents).not.toHaveProperty('Bad Name');
    expect(record.flowStat!.skills[0]!.agents).toEqual({ gemini: 1 });
  });

  it('keeps the previous part of the snapshot when one source fails, instead of writing zeros', async () => {
    const store = flowMemoryStore();
    await refreshFlow({ store, token: 'x', fetcher: fetcher(healthy), now: NOW });
    const broken = { ...healthy, 'flow-stat.dhgb2k5.workers.dev/v1/summary': () => new Response('down', { status: 500 }) };
    const record = (await refreshFlow({ store, token: 'x', fetcher: fetcher(broken), now: new Date('2026-12-11T06:00:00Z') })) as FlowRecord;
    expect(record.flowStat?.installs).toBe(3);
    expect(record.sources.flowStat).toBe('stale');
    expect(store.snapshots).toHaveLength(2);
  });

  it('writes nothing when every source fails', async () => {
    const store = flowMemoryStore();
    const down: Route = () => new Response('down', { status: 503 });
    const result = await refreshFlow({ store, token: 'x', fetcher: fetcher({ 'api.npmjs.org': down, 'api.github.com': down, 'flow-stat.dhgb2k5.workers.dev': down }), now: NOW, log: () => {} });
    expect(result).toBeNull();
    expect(store.snapshots).toHaveLength(0);
  });

  it('runs on the hourly cron next to the GitHub refresh', async () => {
    const ran: string[] = [];
    const handler = scheduledHandler({
      keepAlive: () => memoryStore(),
      github: async () => ran.push('github'),
      flow: async () => ran.push('flow'),
    });
    const context = createExecutionContext();
    handler(createScheduledController({ cron: '0 * * * *' }), ENV, context);
    await waitOnExecutionContext(context);
    expect(ran.sort()).toEqual(['flow', 'github']);
  });
});
