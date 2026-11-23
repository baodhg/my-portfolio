export const SUMMARY_PATH = '/v1/github/summary';
export const SUMMARY_TIMEOUT_MS = 6000;

export interface GithubDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface GithubTrophy {
  name: string;
  value: number | null;
  tier: string;
  step: number;
  of: number;
}

export interface GithubLanguage {
  name: string;
  color: string;
  share: number;
}

export interface GithubCommit {
  sha: string;
  repo: string;
  at: string;
  message: string;
}

export type GithubNotification =
  | { kind: 'star'; at: string; repo: string }
  | { kind: 'merged'; at: string; repo: string; number: number; title: string }
  | { kind: 'follower'; at: string; total: number; gained: number };

export interface LocWeek {
  week: string;
  additions: number;
  deletions: number;
}

export interface GithubLoc {
  syncedAt: string;
  written: { additions: number; deletions: number; commits: number; weeks: LocWeek[] };
  codebase: { repositories: number; code: number; languages: { name: string; code: number; files: number }[] };
}

export interface GithubSummary {
  login: string;
  createdAt: string;
  syncedAt: string;
  today: string;
  totals: {
    contributions: number;
    activeDays: number;
    days: number;
    commits: number | null;
    nonMergeCommits: number | null;
    pullRequests: number;
    merged: number;
    issues: number;
    reviews: number;
    stars: number;
    followers: number;
    repositories: number;
    repositoriesTouched: number | null;
  };
  rank: { level: string; percentile: number };
  trophies: GithubTrophy[];
  streak: { current: number; longest: { length: number; from: string | null; to: string | null }; lastActive: string | null };
  busiest: { date: string; count: number } | null;
  weekdays: number[];
  hours: number[] | null;
  languages: GithubLanguage[] | null;
  dormant: { from: string; to: string; weeks: number; contributions: number } | null;
  weeks: GithubDay[][];
  commits: GithubCommit[];
  notifications: GithubNotification[];
  sources: { calendar: string; totals: string; aggregateSyncedAt: string | null };
  loc?: GithubLoc | null;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const numbers = (value: unknown, length?: number): value is number[] => Array.isArray(value) && value.every(isNumber) && (length === undefined || value.length === length);
const nullableNumber = (value: unknown) => value === null || isNumber(value);

const REQUIRED_TOTALS = ['contributions', 'activeDays', 'days', 'pullRequests', 'merged', 'issues', 'reviews', 'stars', 'followers', 'repositories'];
const NULLABLE_TOTALS = ['commits', 'nonMergeCommits', 'repositoriesTouched'];

function isDay(value: unknown): value is GithubDay {
  return isObject(value) && isString(value.date) && isNumber(value.count) && Number.isInteger(value.level) && (value.level as number) >= 0 && (value.level as number) <= 4;
}

export function parseGithubSummary(value: unknown): GithubSummary | null {
  if (!isObject(value)) return null;
  const { totals, rank, streak, weeks } = value;
  if (!isString(value.login) || !isString(value.syncedAt) || !isString(value.today)) return null;
  if (!isObject(totals) || !REQUIRED_TOTALS.every((key) => isNumber(totals[key])) || !NULLABLE_TOTALS.every((key) => nullableNumber(totals[key]))) return null;
  if (!isObject(rank) || !isString(rank.level) || !isNumber(rank.percentile)) return null;
  if (!isObject(streak) || !isNumber(streak.current) || !isObject(streak.longest) || !isNumber(streak.longest.length)) return null;
  if (!Array.isArray(weeks) || !weeks.every((week) => Array.isArray(week) && week.every(isDay))) return null;
  if (!numbers(value.weekdays, 7)) return null;
  if (value.hours !== null && !numbers(value.hours, 24)) return null;
  if (value.languages !== null && !(Array.isArray(value.languages) && value.languages.every((language) => isObject(language) && isString(language.name) && isString(language.color) && isNumber(language.share)))) return null;
  if (!Array.isArray(value.trophies) || !Array.isArray(value.commits) || !Array.isArray(value.notifications) || !isObject(value.sources)) return null;
  return value as unknown as GithubSummary;
}

function unavailable(reason: string): null {
  console.warn(`GitHub summary unavailable, keeping the baked screens: ${reason}`);
  return null;
}

export function summaryUrl(endpoint: string | null): string | null {
  return endpoint ? `${endpoint.replace(/\/+$/, '')}${SUMMARY_PATH}` : null;
}

export async function loadGithubSummary(options: { endpoint: string | null; url?: string; fetcher?: typeof fetch; timeoutMs?: number }): Promise<GithubSummary | null> {
  const url = options.url ?? summaryUrl(options.endpoint);
  if (!url) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? SUMMARY_TIMEOUT_MS);
  try {
    const response = await (options.fetcher ?? fetch)(url, { signal: controller.signal, credentials: 'omit' });
    if (!response.ok) return unavailable(`HTTP ${response.status}`);
    return parseGithubSummary(await response.json()) ?? unavailable('unexpected shape');
  } catch (error) {
    return unavailable(error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
  }
}
