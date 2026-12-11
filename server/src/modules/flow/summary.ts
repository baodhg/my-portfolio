import { publicJsonHeaders, summaryCacheKey } from '../analytics/summary.ts';
import type { Env } from '../../env.ts';
import type { Api } from '../registry.ts';
import { NPM_PACKAGE, type FlowRecord } from './refresh.ts';
import type { Achievement, FlowStore, NpmSummary } from './store.ts';

export const FLOW_MAX_AGE_SECONDS = 600;
const ACHIEVEMENTS_SHOWN = 12;

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const numOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const strOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const object = (value: unknown): Record<string, unknown> | null => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.map(object).filter((item): item is Record<string, unknown> => item !== null) : []);

export function publicFlow(record: FlowRecord, npm: NpmSummary, achievements: Achievement[]) {
  const github = object(record.github);
  const usage = object(record.flowStat);
  const sources = object(record.sources) ?? {};
  return {
    syncedAt: str(record.takenAt),
    npm: { package: NPM_PACKAGE, total: num(npm.total), last30: num(npm.last30), since: strOrNull(npm.since), weeks: list(npm.weeks).map((week) => ({ week: str(week.week), downloads: num(week.downloads) })) },
    github: github
      ? { stars: num(github.stars), forks: num(github.forks), openIssues: num(github.openIssues), releases: num(github.releases), latestRelease: strOrNull(github.latestRelease), releasedAt: strOrNull(github.releasedAt), merged: num(github.merged), pushedAt: strOrNull(github.pushedAt) }
      : null,
    usage: usage
      ? { since: str(usage.since), until: str(usage.until), installs: num(usage.installs), skills: list(usage.skills).map((skill) => ({ skill: str(skill.skill), sessions: num(skill.sessions), claude: num(skill.claude), codex: num(skill.codex) })) }
      : null,
    achievements: achievements.map((a) => ({ happenedOn: str(a.happened_on), project: str(a.project), title: str(a.title), metric: strOrNull(a.metric), value: numOrNull(a.value === null ? null : Number(a.value)), unit: strOrNull(a.unit), link: strOrNull(a.link) })),
    sources: { npm: str(sources.npm), github: str(sources.github), usage: str(sources.flowStat) },
  };
}

export function mountFlowSummary(routes: Api, storeFor: (bindings: Env) => FlowStore, cache: Cache | null): void {
  routes.get('/summary', async (c) => {
    const key = summaryCacheKey(c.req.url);
    const cached = cache ? await cache.match(key) : undefined;
    if (cached) return new Response(await cached.text(), { headers: publicJsonHeaders(FLOW_MAX_AGE_SECONDS) });
    const store = storeFor(c.env);
    const latest = await store.latestSnapshot();
    if (!latest) return new Response(JSON.stringify({ error: 'no_snapshot' }), { status: 503, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    const [npm, achievements] = await Promise.all([store.npmSummary(NPM_PACKAGE), store.listAchievements(ACHIEVEMENTS_SHOWN)]);
    const body = JSON.stringify(publicFlow(latest as FlowRecord, npm, achievements));
    if (cache) await cache.put(key, new Response(body, { headers: publicJsonHeaders(FLOW_MAX_AGE_SECONDS) }));
    return new Response(body, { headers: publicJsonHeaders(FLOW_MAX_AGE_SECONDS) });
  });
}
