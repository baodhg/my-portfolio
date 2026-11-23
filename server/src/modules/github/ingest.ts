import type { Api } from '../registry.ts';
import type { Env } from '../../env.ts';
import type { PrivateAggregate } from './snapshot.ts';
import type { GithubStore } from './store.ts';

export const MAX_AGGREGATE_BYTES = 64 * 1024;

export interface LocWeek {
  week: string;
  additions: number;
  deletions: number;
}

export interface Aggregate extends PrivateAggregate {
  loc: {
    written: { additions: number; deletions: number; commits: number; weeks: LocWeek[] };
    codebase: { repositories: number; code: number; languages: { name: string; code: number; files: number }[] };
  };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const COUNTS = ['commits', 'nonMergeCommits', 'pullRequests', 'merged', 'issues', 'reviews', 'repositories'] as const;

export function parseAggregate(value: unknown): Aggregate | null {
  if (!isObject(value) || typeof value.syncedAt !== 'string' || Number.isNaN(Date.parse(value.syncedAt))) return null;
  if (!COUNTS.every((key) => isCount(value[key]))) return null;
  if (!Array.isArray(value.hours) || value.hours.length !== 24 || !value.hours.every(isCount)) return null;
  if (!Array.isArray(value.languages) || value.languages.length > 12 || !value.languages.every((l) => isObject(l) && typeof l.name === 'string' && typeof l.color === 'string' && isCount(l.share))) return null;
  const loc = value.loc;
  if (!isObject(loc) || !isObject(loc.written) || !isObject(loc.codebase)) return null;
  const { written, codebase } = loc;
  if (!isCount(written.additions) || !isCount(written.deletions) || !isCount(written.commits) || !Array.isArray(written.weeks) || written.weeks.length > 600) return null;
  if (!written.weeks.every((w) => isObject(w) && typeof w.week === 'string' && DATE.test(w.week) && isCount(w.additions) && isCount(w.deletions))) return null;
  if (!isCount(codebase.repositories) || !isCount(codebase.code) || !Array.isArray(codebase.languages) || codebase.languages.length > 40) return null;
  if (!codebase.languages.every((l) => isObject(l) && typeof l.name === 'string' && isCount(l.code) && isCount(l.files))) return null;
  const count = (key: (typeof COUNTS)[number]) => value[key] as number;
  return {
    syncedAt: new Date(value.syncedAt).toISOString(),
    commits: count('commits'),
    nonMergeCommits: count('nonMergeCommits'),
    pullRequests: count('pullRequests'),
    merged: count('merged'),
    issues: count('issues'),
    reviews: count('reviews'),
    repositories: count('repositories'),
    hours: (value.hours as number[]).map(Number),
    languages: (value.languages as { name: string; color: string; share: number }[]).map((l) => ({ name: l.name.slice(0, 40), color: l.color.slice(0, 16), share: l.share })),
    loc: {
      written: { additions: written.additions, deletions: written.deletions, commits: written.commits, weeks: (written.weeks as LocWeek[]).map((w) => ({ week: w.week, additions: w.additions, deletions: w.deletions })) },
      codebase: { repositories: codebase.repositories, code: codebase.code, languages: (codebase.languages as { name: string; code: number; files: number }[]).map((l) => ({ name: l.name.slice(0, 40), code: l.code, files: l.files })) },
    },
  };
}

export function alignLocWeeks(weeks: readonly LocWeek[], calendar: readonly string[]): LocWeek[] {
  const byWeek = new Map(weeks.map((week) => [week.week, week]));
  return calendar.map((week) => ({ week, additions: byWeek.get(week)?.additions ?? 0, deletions: byWeek.get(week)?.deletions ?? 0 }));
}

async function sameToken(given: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(given)), crypto.subtle.digest('SHA-256', encoder.encode(expected))]);
  const left = new Uint8Array(a), right = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return difference === 0;
}

export function mountIngest(routes: Api, storeFor: (bindings: Env) => GithubStore, saved?: (bindings: Env) => Promise<unknown>): void {
  routes.post('/loc', async (c) => {
    const expected = c.env.STATS_INGEST_TOKEN;
    const given = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!expected || !given || !(await sameToken(given, expected))) return c.json({ error: 'unauthorized' }, 401);
    const raw = await c.req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_AGGREGATE_BYTES) return c.json({ error: 'too_large' }, 413);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return c.json({ error: 'invalid_json' }, 400);
    }
    const aggregate = parseAggregate(parsed);
    if (!aggregate) return c.json({ error: 'invalid_shape' }, 400);
    await storeFor(c.env).saveAggregate(aggregate);
    if (saved) c.executionCtx.waitUntil(saved(c.env));
    return c.body(null, 204);
  });
}
