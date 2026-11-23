import { publicJsonHeaders, summaryCacheKey } from '../analytics/summary.ts';
import type { Api } from '../registry.ts';
import type { GithubRecord } from './refresh.ts';
import type { GithubStore } from './store.ts';
import type { Env } from '../../env.ts';

export const GITHUB_MAX_AGE_SECONDS = 600;
const NOTIFICATIONS = 10;

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const numOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const strOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const list = <T>(value: unknown, map: (item: Record<string, unknown>) => T): T[] => (Array.isArray(value) ? value.filter((item) => typeof item === 'object' && item !== null).map((item) => map(item as Record<string, unknown>)) : []);
const object = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {});

type Notification = { kind: 'star'; at: string; repo: string } | { kind: 'merged'; at: string; repo: string; number: number; title: string } | { kind: 'follower'; at: string; total: number; gained: number };

function publicLoc(value: unknown) {
  if (!value || typeof value !== 'object') return null;
  const loc = object(value);
  const written = object(loc.written);
  const codebase = object(loc.codebase);
  return {
    syncedAt: str(loc.syncedAt),
    written: { additions: num(written.additions), deletions: num(written.deletions), commits: num(written.commits), weeks: list(written.weeks, (week) => ({ week: str(week.week), additions: num(week.additions), deletions: num(week.deletions) })) },
    codebase: { repositories: num(codebase.repositories), code: num(codebase.code), languages: list(codebase.languages, (language) => ({ name: str(language.name), code: num(language.code), files: num(language.files) })) },
  };
}

export function publicGithub(record: GithubRecord) {
  const snapshot = object(record.snapshot);
  const totals = object(snapshot.totals);
  const rank = object(snapshot.rank);
  const streak = object(snapshot.streak);
  const longest = object(streak.longest);
  const busiest = snapshot.busiest ? object(snapshot.busiest) : null;
  const dormant = snapshot.dormant ? object(snapshot.dormant) : null;
  const sources = object(snapshot.sources);
  const recent = object(record.recent);
  const notifications: Notification[] = [
    ...list(recent.stars, (star) => ({ kind: 'star' as const, at: str(star.at), repo: str(star.repo) })),
    ...list(recent.merged, (merge) => ({ kind: 'merged' as const, at: str(merge.at), repo: str(merge.repo), number: num(merge.number), title: str(merge.title) })),
    ...list(recent.followers, (follower) => ({ kind: 'follower' as const, at: str(follower.at), total: num(follower.total), gained: num(follower.gained) })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, NOTIFICATIONS);
  return {
    login: str(snapshot.login),
    createdAt: str(snapshot.createdAt),
    syncedAt: str(record.takenAt),
    today: str(snapshot.today),
    totals: {
      contributions: num(totals.contributions),
      activeDays: num(totals.activeDays),
      days: num(totals.days),
      commits: numOrNull(totals.commits),
      nonMergeCommits: numOrNull(totals.nonMergeCommits),
      pullRequests: num(totals.pullRequests),
      merged: num(totals.merged),
      issues: num(totals.issues),
      reviews: num(totals.reviews),
      stars: num(totals.stars),
      followers: num(totals.followers),
      repositories: num(totals.repositories),
      repositoriesTouched: numOrNull(totals.repositoriesTouched),
    },
    rank: { level: str(rank.level), percentile: num(rank.percentile) },
    trophies: list(snapshot.trophies, (trophy) => ({ name: str(trophy.name), value: numOrNull(trophy.value), tier: str(trophy.tier), step: num(trophy.step), of: num(trophy.of) })),
    streak: { current: num(streak.current), longest: { length: num(longest.length), from: strOrNull(longest.from), to: strOrNull(longest.to) }, lastActive: strOrNull(streak.lastActive) },
    busiest: busiest ? { date: str(busiest.date), count: num(busiest.count) } : null,
    weekdays: Array.isArray(snapshot.weekdays) ? snapshot.weekdays.map(num) : [],
    hours: Array.isArray(snapshot.hours) ? snapshot.hours.map(num) : null,
    languages: Array.isArray(snapshot.languages) ? list(snapshot.languages, (language) => ({ name: str(language.name), color: str(language.color), share: num(language.share) })) : null,
    dormant: dormant ? { from: str(dormant.from), to: str(dormant.to), weeks: num(dormant.weeks), contributions: num(dormant.contributions) } : null,
    weeks: Array.isArray(snapshot.weeks) ? snapshot.weeks.map((week) => list(week, (day) => ({ date: str(day.date), count: num(day.count), level: num(day.level) }))) : [],
    commits: list(recent.commits, (commit) => ({ sha: str(commit.sha), repo: str(commit.repo), at: str(commit.at), message: str(commit.message) })),
    notifications,
    sources: { calendar: str(sources.calendar), totals: str(sources.totals), aggregateSyncedAt: strOrNull(sources.aggregateSyncedAt) },
    loc: publicLoc(record.loc),
  };
}

export function mountGithubSummary(routes: Api, storeFor: (bindings: Env) => GithubStore, cache: Cache | null): void {
  routes.get('/summary', async (c) => {
    const key = summaryCacheKey(c.req.url);
    const cached = cache ? await cache.match(key) : undefined;
    if (cached) return new Response(await cached.text(), { headers: publicJsonHeaders(GITHUB_MAX_AGE_SECONDS) });
    const [latest] = await storeFor(c.env).recentSnapshots(1);
    if (!latest) return new Response(JSON.stringify({ error: 'no_snapshot' }), { status: 503, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    const body = JSON.stringify(publicGithub(latest as GithubRecord));
    if (cache) await cache.put(key, new Response(body, { headers: publicJsonHeaders(GITHUB_MAX_AGE_SECONDS) }));
    return new Response(body, { headers: publicJsonHeaders(GITHUB_MAX_AGE_SECONDS) });
  });
}
