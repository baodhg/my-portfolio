export const FLOW_SUMMARY_PATH = '/v1/flow/summary';
export const FLOW_TIMEOUT_MS = 6000;
export const FLOW_REFRESH_MS = 10 * 60_000;

export interface FlowSkill {
  skill: string;
  sessions: number;
  agents: Record<string, number>;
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
  npm: { package: string; total: number; last30: number; since: string | null; weeks: { week: string; downloads: number }[]; days?: { day: string; downloads: number }[]; best?: { day: string; downloads: number } | null };
  github: { stars: number; forks: number; openIssues: number; releases: number; latestRelease: string | null; releasedAt: string | null; merged: number; pushedAt: string | null; releaseDays?: string[] } | null;
  usage: { since: string; until: string; installs: number; agents?: Record<string, number>; skills: FlowSkill[] } | null;
  achievements: FlowAchievement[];
  sources?: { npm: string; github: string; usage: string };
}

export type RecordIcon = 'download' | 'trophy' | 'tag' | 'merge';

export interface FlowCard {
  records: { icon: RecordIcon; label: string; value: string; note: string; highlight: boolean }[];
  days: { day: string; downloads: number; release: boolean }[];
  peak: { index: number; downloads: number; shown?: number } | null;
  axis: { index: number; text: string }[];
  agents: { id: string; share: number }[];
  skills: { name: string; total: number; parts: { agent: string; count: number }[] }[];
  most?: number;
  sessions: number;
  skillCount: number;
  live: boolean;
  syncedAt: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isCounts = (value: unknown): value is Record<string, number> => isObject(value) && Object.values(value).every(isNumber);

export function parseFlowSummary(value: unknown): FlowSummary | null {
  if (!isObject(value) || typeof value.syncedAt !== 'string' || !isObject(value.npm) || !Array.isArray(value.achievements)) return null;
  const npm = value.npm;
  if (!isNumber(npm.total) || !isNumber(npm.last30) || !Array.isArray(npm.weeks) || !npm.weeks.every((week) => isObject(week) && typeof week.week === 'string' && isNumber(week.downloads))) return null;
  if (value.github !== null && !(isObject(value.github) && isNumber(value.github.stars) && isNumber(value.github.releases) && isNumber(value.github.merged))) return null;
  if (value.usage !== null && !(isObject(value.usage) && isNumber(value.usage.installs) && Array.isArray(value.usage.skills) && value.usage.skills.every((s) => isObject(s) && typeof s.skill === 'string' && isNumber(s.sessions)))) return null;
  if (!value.achievements.every((a) => isObject(a) && typeof a.title === 'string' && typeof a.happenedOn === 'string')) return null;
  if (npm.days !== undefined && !(Array.isArray(npm.days) && npm.days.every((day) => isObject(day) && typeof day.day === 'string' && isNumber(day.downloads)))) return null;
  if (npm.best !== undefined && npm.best !== null && !(isObject(npm.best) && typeof npm.best.day === 'string' && isNumber(npm.best.downloads))) return null;
  if (isObject(value.github) && value.github.releaseDays !== undefined && !(Array.isArray(value.github.releaseDays) && value.github.releaseDays.every((day) => typeof day === 'string'))) return null;
  if (isObject(value.usage) && value.usage.agents !== undefined && !isCounts(value.usage.agents)) return null;
  if (isObject(value.usage) && Array.isArray(value.usage.skills) && !value.usage.skills.every((s) => isObject(s) && (s.agents === undefined || isCounts(s.agents)))) return null;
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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAYS_SHOWN = 60;
export const SKILL_ROWS = 8;
export const AGENTS_SHOWN = 4;
export const OTHER_AGENT = 'other';

export function shortDay(day: string): string {
  const [, month, date] = day.split('-').map(Number);
  return month && date ? `${MONTHS[month - 1]} ${date}` : day;
}

export function fullNumber(value: number): string {
  return value >= 100_000 ? compact(value) : Math.round(value).toLocaleString('en-US');
}

function sumOf(values: number[]): number {
  return values.reduce((total, n) => total + n, 0);
}

function agentTotals(usage: NonNullable<FlowSummary['usage']>): [string, number][] {
  const totals = new Map<string, number>(Object.entries(usage.agents ?? {}));
  if (!totals.size) for (const skill of usage.skills) for (const [agent, n] of Object.entries(skill.agents ?? {})) totals.set(agent, (totals.get(agent) ?? 0) + n);
  return [...totals.entries()].filter(([, n]) => n > 0).sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
}

function axisOf(days: FlowCard['days']): FlowCard['axis'] {
  if (!days.length) return [];
  const last = days.length - 1;
  const axis = [{ index: 0, text: shortDay(days[0]!.day) }];
  const room = 5;
  const middle = days
    .map((day, index) => ({ day, index }))
    .filter(({ day, index }) => day.release && index >= room && index <= last - room)
    .sort((a, b) => Math.abs(a.index - last / 2) - Math.abs(b.index - last / 2))[0];
  if (middle) axis.push({ index: middle.index, text: shortDay(middle.day.day) });
  if (last > 0) axis.push({ index: last, text: shortDay(days[last]!.day) });
  return axis;
}

export function flowCard(summary: FlowSummary, options: { timeZone?: string } = {}): FlowCard {
  const github = summary.github;
  const releaseDays = new Set(github?.releaseDays ?? []);
  const stored = summary.npm.days ?? [];
  const first = stored.findIndex((day) => day.downloads > 0);
  const settled = stored.at(-1)?.downloads === 0 ? stored.slice(0, -1) : stored;
  const days = (first < 0 ? [] : settled.slice(first)).slice(-DAYS_SHOWN).map((day) => ({ ...day, release: releaseDays.has(day.day) }));
  const peakDownloads = Math.max(0, ...days.map((day) => day.downloads));
  const best = summary.npm.best ?? null;
  const since = summary.npm.since;
  const records: FlowCard['records'] = [
    { icon: 'download', label: 'Downloads', value: fullNumber(summary.npm.total), note: since ? `since ${shortDay(since)}` : 'on npm', highlight: false },
    { icon: 'trophy', label: 'Best day', value: best ? fullNumber(best.downloads) : '–', note: best ? (best.day === since ? 'on launch day' : `on ${shortDay(best.day)}`) : '', highlight: true },
    { icon: 'tag', label: 'Releases', value: github ? String(github.releases) : '–', note: github?.latestRelease ? `latest ${github.latestRelease}` : '', highlight: false },
    { icon: 'merge', label: 'Merged', value: github ? fullNumber(github.merged) : '–', note: 'pull requests', highlight: false },
  ];
  const totals = summary.usage ? agentTotals(summary.usage) : [];
  const shown = totals.length > AGENTS_SHOWN ? totals.slice(0, AGENTS_SHOWN - 1) : totals;
  const folded = new Set(totals.slice(shown.length).map(([agent]) => agent));
  const legend = folded.size ? [...shown.map(([agent]) => agent), OTHER_AGENT] : shown.map(([agent]) => agent);
  const all = Math.max(1, sumOf(totals.map(([, n]) => n)));
  const countFor = (agents: Record<string, number>, id: string) => (id === OTHER_AGENT ? sumOf([...folded].map((agent) => agents[agent] ?? 0)) : agents[id] ?? 0);
  const usedSkills = (summary.usage?.skills ?? []).filter((skill) => skill.sessions > 0);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, ...(options.timeZone ? { timeZone: options.timeZone } : {}) });
  const synced = Date.parse(summary.syncedAt);
  return {
    records,
    days,
    peak: peakDownloads > 0 ? { index: days.findIndex((day) => day.downloads === peakDownloads), downloads: peakDownloads } : null,
    axis: axisOf(days),
    agents: legend.map((id) => ({ id, share: Math.round((100 * (id === OTHER_AGENT ? sumOf([...folded].map((agent) => totals.find(([name]) => name === agent)?.[1] ?? 0)) : totals.find(([name]) => name === id)?.[1] ?? 0)) / all) })),
    skills: usedSkills.slice(0, SKILL_ROWS).map((skill) => {
      const agents = skill.agents ?? {};
      const parts = legend.map((agent) => ({ agent, count: countFor(agents, agent) })).filter((part) => part.count > 0);
      return { name: skill.skill, total: skill.sessions, parts };
    }),
    sessions: totals.length ? sumOf(totals.map(([, n]) => n)) : sumOf(usedSkills.map((skill) => skill.sessions)),
    skillCount: usedSkills.length,
    live: !summary.sources || Object.values(summary.sources).every((state) => state === 'live'),
    syncedAt: Number.isFinite(synced) ? time.format(synced) : '',
  };
}

let current: FlowSummary | null = null;

export function currentFlow(): FlowSummary | null {
  return current;
}

export function setCurrentFlow(summary: FlowSummary | null): void {
  current = summary;
}
