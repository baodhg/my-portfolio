export const FLOW_SUMMARY_PATH = '/v1/flow/summary';
export const FLOW_TIMEOUT_MS = 6000;
const SKILLS_SHOWN = 7;
const ACHIEVEMENTS_SHOWN = 3;

export interface FlowSkill {
  skill: string;
  sessions: number;
  claude: number;
  codex: number;
}

export interface FlowAchievement {
  happenedOn: string;
  project: string;
  title: string;
  metric: string | null;
  value: number | null;
  unit: string | null;
  link: string | null;
}

export interface FlowSummary {
  syncedAt: string;
  npm: { package: string; total: number; last30: number; since: string | null; weeks: { week: string; downloads: number }[] };
  github: { stars: number; forks: number; openIssues: number; releases: number; latestRelease: string | null; releasedAt: string | null; merged: number; pushedAt: string | null } | null;
  usage: { since: string; until: string; installs: number; skills: FlowSkill[] } | null;
  achievements: FlowAchievement[];
}

export interface FlowView {
  tiles: { label: string; value: string; note: string }[];
  skills: { name: string; sessions: string; share: number }[];
  installs: number;
  weeks: number[];
  weekPeak: number;
  achievements: { date: string; title: string; figure: string }[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function parseFlowSummary(value: unknown): FlowSummary | null {
  if (!isObject(value) || typeof value.syncedAt !== 'string' || !isObject(value.npm) || !Array.isArray(value.achievements)) return null;
  const npm = value.npm;
  if (!isNumber(npm.total) || !isNumber(npm.last30) || !Array.isArray(npm.weeks) || !npm.weeks.every((week) => isObject(week) && typeof week.week === 'string' && isNumber(week.downloads))) return null;
  if (value.github !== null && !(isObject(value.github) && isNumber(value.github.stars) && isNumber(value.github.releases) && isNumber(value.github.merged))) return null;
  if (value.usage !== null && !(isObject(value.usage) && isNumber(value.usage.installs) && Array.isArray(value.usage.skills) && value.usage.skills.every((s) => isObject(s) && typeof s.skill === 'string' && isNumber(s.sessions)))) return null;
  if (!value.achievements.every((a) => isObject(a) && typeof a.title === 'string' && typeof a.happenedOn === 'string')) return null;
  return value as unknown as FlowSummary;
}

export function flowSummaryUrl(endpoint: string | null): string | null {
  return endpoint ? `${endpoint.replace(/\/+$/, '')}${FLOW_SUMMARY_PATH}` : null;
}

export async function loadFlowSummary(options: { endpoint: string | null; fetcher?: typeof fetch; timeoutMs?: number }): Promise<FlowSummary | null> {
  const url = flowSummaryUrl(options.endpoint);
  if (!url) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? FLOW_TIMEOUT_MS);
  try {
    const response = await (options.fetcher ?? fetch)(url, { signal: controller.signal, credentials: 'omit' });
    if (!response.ok) return null;
    return parseFlowSummary(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function compact(value: number): string {
  const sign = value < 0 ? '-' : '';
  const n = Math.abs(value);
  if (n >= 1_000_000) return `${sign}${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${sign}${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `${sign}${Math.round(n)}`;
}

function figureOf(a: FlowAchievement): string {
  if (a.value === null) return a.metric ?? '';
  const unit = a.unit ?? '';
  const number = `${a.value > 0 && unit === '%' ? '+' : ''}${Number.isInteger(a.value) ? a.value : a.value.toFixed(1)}`;
  return `${number}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}${a.metric ? ` ${a.metric}` : ''}`;
}

export function flowView(summary: FlowSummary): FlowView {
  const github = summary.github;
  const skills = (summary.usage?.skills ?? []).filter((s) => s.sessions > 0).slice(0, SKILLS_SHOWN);
  const top = Math.max(1, ...skills.map((s) => s.sessions));
  const weeks = summary.npm.weeks.map((week) => week.downloads);
  return {
    tiles: [
      { label: 'npm downloads', value: compact(summary.npm.total), note: `${compact(summary.npm.last30)} / 30d` },
      { label: 'Releases', value: github ? String(github.releases) : '–', note: github?.latestRelease ?? '' },
      { label: 'Merged PRs', value: github ? compact(github.merged) : '–', note: github ? `${github.stars} stars` : '' },
      { label: 'Shared installs', value: summary.usage ? compact(summary.usage.installs) : '–', note: 'last 30 days' },
    ],
    skills: skills.map((s) => ({ name: s.skill, sessions: compact(s.sessions), share: s.sessions / top })),
    installs: summary.usage?.installs ?? 0,
    weeks,
    weekPeak: Math.max(0, ...weeks),
    achievements: summary.achievements.slice(0, ACHIEVEMENTS_SHOWN).map((a) => ({ date: a.happenedOn, title: a.title, figure: figureOf(a) })),
  };
}

let current: FlowSummary | null = null;

export function currentFlow(): FlowSummary | null {
  return current;
}

export function setCurrentFlow(summary: FlowSummary | null): void {
  current = summary;
}
