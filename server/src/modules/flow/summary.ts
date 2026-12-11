import { publicJsonHeaders, summaryCacheKey } from '../analytics/summary.ts';
import type { Env } from '../../env.ts';
import type { Api } from '../registry.ts';
import { NPM_PACKAGE, type FlowRecord } from './refresh.ts';
import type { Achievement, FlowStore, NpmDay, NpmSummary } from './store.ts';

export const FLOW_MAX_AGE_SECONDS = 600;
const ACHIEVEMENTS_SHOWN = 12;
export const DAYS_SHOWN = 60;
const AGENT = /^[a-z][a-z0-9-]{1,23}$/;

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const numOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const strOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const object = (value: unknown): Record<string, unknown> | null => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.map(object).filter((item): item is Record<string, unknown> => item !== null) : []);

const counts = (value: unknown): Record<string, number> => {
  const source = object(value) ?? {};
  return Object.fromEntries(
    Object.entries(source)
      .filter(([name, n]) => AGENT.test(name) && num(n) > 0)
      .map(([name, n]) => [name, num(n)] as const)
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, 12),
  );
};

const agentsOf = (row: Record<string, unknown>) => counts(row.agents ?? { claude: row.claude, codex: row.codex });

function totalsOf(skills: Record<string, number>[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const agents of skills) for (const [name, n] of Object.entries(agents)) totals[name] = (totals[name] ?? 0) + n;
  return counts(totals);
}

export function publicFlow(record: FlowRecord, npm: NpmSummary & { days?: NpmDay[]; best?: NpmDay | null }, achievements: Achievement[]) {
  const github = object(record.github);
  const usage = object(record.flowStat);
  const sources = object(record.sources) ?? {};
  return {
    syncedAt: str(record.takenAt),
    npm: { package: NPM_PACKAGE, total: num(npm.total), last30: num(npm.last30), since: strOrNull(npm.since), weeks: list(npm.weeks).map((week) => ({ week: str(week.week), downloads: num(week.downloads) })), days: list(npm.days).map((day) => ({ day: str(day.day), downloads: num(day.downloads) })), best: npm.best ? { day: str(npm.best.day), downloads: num(npm.best.downloads) } : null },
    github: github
      ? { stars: num(github.stars), forks: num(github.forks), openIssues: num(github.openIssues), releases: num(github.releases), latestRelease: strOrNull(github.latestRelease), releasedAt: strOrNull(github.releasedAt), merged: num(github.merged), pushedAt: strOrNull(github.pushedAt), releaseDays: (Array.isArray(github.releaseDays) ? github.releaseDays : []).filter((day): day is string => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) }
      : null,
    usage: usage
      ? (() => {
          const skills = list(usage.skills).map((skill) => ({ skill: str(skill.skill), sessions: num(skill.sessions), agents: agentsOf(skill) }));
          const agents = object(usage.agents) ? counts(usage.agents) : totalsOf(skills.map((skill) => skill.agents));
          return { since: str(usage.since), until: str(usage.until), installs: num(usage.installs), agents, skills };
        })()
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
    const [npm, days, best, achievements] = await Promise.all([store.npmSummary(NPM_PACKAGE), store.npmDays(NPM_PACKAGE, DAYS_SHOWN), store.npmBest(NPM_PACKAGE), store.listAchievements(ACHIEVEMENTS_SHOWN)]);
    const body = JSON.stringify(publicFlow(latest as FlowRecord, { ...npm, days, best }, achievements));
    if (cache) await cache.put(key, new Response(body, { headers: publicJsonHeaders(FLOW_MAX_AGE_SECONDS) }));
    return new Response(body, { headers: publicJsonHeaders(FLOW_MAX_AGE_SECONDS) });
  });
}
