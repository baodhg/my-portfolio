import type { BoundWorker } from '../../env.ts';
import type { FlowStore, NpmDay } from './store.ts';

export const NPM_PACKAGE = 'flow-harness';
export const FLOW_REPO = 'baodhg/FLOW-Harness';
export const FLOW_STAT_URL = 'https://flow-stat.dhgb2k5.workers.dev';
export const NPM_FIRST_DAYS = 545;
const NPM_REFILL_DAYS = 7;
const TOP_SKILLS = 17;
const MAX_AGENTS = 12;
const RELEASE_WINDOW_DAYS = 90;
const VN_OFFSET_MS = 7 * 3_600_000;
const AGENT = /^[a-z][a-z0-9-]{1,23}$/;
const DAY_MS = 86_400_000;

export interface FlowGithub {
  stars: number;
  forks: number;
  openIssues: number;
  releases: number;
  latestRelease: string | null;
  releasedAt: string | null;
  merged: number;
  pushedAt: string | null;
  releaseDays: string[];
}

export interface FlowStat {
  since: string;
  until: string;
  installs: number;
  agents: Record<string, number>;
  skills: { skill: string; sessions: number; agents: Record<string, number> }[];
}

type Freshness = 'live' | 'stale' | 'missing';

export interface FlowRecord {
  takenAt: string;
  github: FlowGithub | null;
  flowStat: FlowStat | null;
  sources: { npm: Freshness; github: Freshness; flowStat: Freshness };
}

export interface RefreshOptions {
  store: FlowStore;
  token?: string;
  fetcher?: typeof fetch;
  flowStat?: BoundWorker;
  now?: Date;
  log?: (message: string) => void;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);
const strOrNull = (value: unknown) => (typeof value === 'string' ? value : null);

async function getJson(fetcher: typeof fetch, url: string, headers: Record<string, string> = {}): Promise<{ body: unknown; response: Response }> {
  const response = await fetcher(url, { headers: { accept: 'application/json', 'user-agent': 'baodhg-api', ...headers } });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return { body: await response.json(), response };
}

async function refreshNpm(store: FlowStore, fetcher: typeof fetch, now: Date): Promise<void> {
  const until = isoDay(now.getTime() - DAY_MS);
  const latest = await store.latestDownloadDay(NPM_PACKAGE);
  const from = latest ? isoDay(Date.parse(`${until}T00:00:00Z`) - NPM_REFILL_DAYS * DAY_MS) : isoDay(Date.parse(`${until}T00:00:00Z`) - (NPM_FIRST_DAYS - 1) * DAY_MS);
  const { body } = await getJson(fetcher, `https://api.npmjs.org/downloads/range/${from}:${until}/${NPM_PACKAGE}`);
  const rows = (body as { downloads?: unknown }).downloads;
  if (!Array.isArray(rows)) throw new Error('npm answered without downloads');
  const days: NpmDay[] = rows
    .filter((row): row is { day: string; downloads: number } => typeof row?.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.day))
    .map((row) => ({ day: row.day, downloads: num(row.downloads) }));
  await store.saveDownloads(NPM_PACKAGE, days);
}

function lastPage(link: string | null): number | null {
  const match = link && /[?&]page=(\d+)>;\s*rel="last"/.exec(link);
  return match ? Number(match[1]) : null;
}

async function readGithub(fetcher: typeof fetch, token: string | undefined, now: Date): Promise<FlowGithub> {
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const repo = (await getJson(fetcher, `https://api.github.com/repos/${FLOW_REPO}`, headers)).body as Record<string, unknown>;
  if (repo.private === true) throw new Error('repository is private');
  const releases = await getJson(fetcher, `https://api.github.com/repos/${FLOW_REPO}/releases?per_page=1`, headers);
  const list = Array.isArray(releases.body) ? (releases.body as Record<string, unknown>[]) : [];
  const recent = await getJson(fetcher, `https://api.github.com/repos/${FLOW_REPO}/releases?per_page=100`, headers);
  const oldest = isoDay(now.getTime() + VN_OFFSET_MS - RELEASE_WINDOW_DAYS * DAY_MS);
  const releaseDays = [...new Set((Array.isArray(recent.body) ? (recent.body as Record<string, unknown>[]) : [])
    .map((release) => (typeof release.published_at === 'string' ? Date.parse(release.published_at) : Number.NaN))
    .filter((ms) => Number.isFinite(ms))
    .map((ms) => isoDay(ms + VN_OFFSET_MS)))]
    .filter((day) => day >= oldest)
    .sort();
  const merged = (await getJson(fetcher, `https://api.github.com/search/issues?q=${encodeURIComponent(`repo:${FLOW_REPO} is:pr is:merged`)}&per_page=1`, headers)).body as Record<string, unknown>;
  return {
    stars: num(repo.stargazers_count),
    forks: num(repo.forks_count),
    openIssues: num(repo.open_issues_count),
    releases: lastPage(releases.response.headers.get('link')) ?? list.length,
    latestRelease: strOrNull(list[0]?.tag_name),
    releasedAt: strOrNull(list[0]?.published_at),
    merged: num(merged.total_count),
    pushedAt: strOrNull(repo.pushed_at),
    releaseDays,
  };
}

async function readFlowStat(fetcher: typeof fetch): Promise<FlowStat> {
  const body = (await getJson(fetcher, `${FLOW_STAT_URL}/v1/summary?days=30`)).body as Record<string, unknown>;
  if (typeof body.since !== 'string' || typeof body.until !== 'string' || !Array.isArray(body.skills)) throw new Error('flow-stat answered an unknown shape');
  const skills = (body.skills as Record<string, unknown>[])
    .filter((row) => typeof row?.skill === 'string' && /^[a-z0-9-]{1,40}$/.test(row.skill as string))
    .slice(0, TOP_SKILLS)
    .map((row) => ({ skill: row.skill as string, sessions: num(row.sessions), agents: agentCounts(row.agents ?? { claude: row.claude, codex: row.codex }) }));
  return { since: body.since, until: body.until, installs: num(body.installs), agents: agentCounts(body.agents), skills };
}

function agentCounts(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([name]) => AGENT.test(name))
    .map(([name, count]) => [name, num(count)] as const)
    .filter(([, count]) => count > 0)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, MAX_AGENTS);
  return Object.fromEntries(entries);
}

export async function refreshFlow(options: RefreshOptions): Promise<FlowRecord | null> {
  const { store, token, fetcher = fetch, now = new Date(), log = console.error, flowStat: boundStat } = options;
  const previous = (await store.latestSnapshot().catch(() => null)) as FlowRecord | null;
  const settled = await Promise.allSettled([refreshNpm(store, fetcher, now), readGithub(fetcher, token, now), readFlowStat(boundStat ? (input, init) => boundStat.fetch(input, init) : fetcher)]);
  const [npm, github, flowStat] = settled;
  for (const [name, result] of [['npm', npm], ['github', github], ['flow-stat', flowStat]] as const) {
    if (result.status === 'rejected') log(`refresh of FLOW numbers: ${name} failed: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
  }
  if (settled.every((result) => result.status === 'rejected')) return null;
  const pick = <T>(result: PromiseSettledResult<T>, old: T | null | undefined): [T | null, Freshness] =>
    result.status === 'fulfilled' ? [result.value, 'live'] : old ? [old, 'stale'] : [null, 'missing'];
  const [githubPart, githubFresh] = pick(github, previous?.github);
  const [statPart, statFresh] = pick(flowStat, previous?.flowStat);
  const record: FlowRecord = {
    takenAt: now.toISOString(),
    github: githubPart,
    flowStat: statPart,
    sources: { npm: npm.status === 'fulfilled' ? 'live' : 'stale', github: githubFresh, flowStat: statFresh },
  };
  await store.saveSnapshot(record);
  return record;
}
