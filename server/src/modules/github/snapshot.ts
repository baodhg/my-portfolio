export type Level = 0 | 1 | 2 | 3 | 4;

export interface CalendarInputDay {
  date: string;
  contributionCount: number;
  contributionLevel?: string;
  color?: string;
}

export interface YearCalendar {
  weeks: { contributionDays: CalendarInputDay[] }[];
}

export interface CalendarDay {
  date: string;
  count: number;
  level: Level;
  weekday: number;
}

export interface PublicProfile {
  login: string;
  createdAt: string;
  followers: number;
  repositories: number;
  stars: number;
  pullRequests: number;
  merged: number;
  issues: number;
  reviews: number;
  commits?: number;
}

export interface Language {
  name: string;
  color: string;
  share: number;
}

export interface PrivateAggregate {
  syncedAt: string;
  commits: number;
  nonMergeCommits: number;
  pullRequests: number;
  merged: number;
  issues: number;
  reviews: number;
  repositories: number;
  hours: number[];
  languages: Language[];
}

export interface RankInput {
  commits: number;
  pullRequests: number;
  issues: number;
  reviews: number;
  stars: number;
  followers: number;
}

export interface Trophy {
  name: string;
  value: number | null;
  tier: string;
  step: number;
  of: number;
}

export interface Streaks {
  current: number;
  longest: { length: number; from: string | null; to: string | null };
  lastActive: string | null;
}

export interface Snapshot {
  login: string;
  createdAt: string;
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
  trophies: Trophy[];
  streak: Streaks;
  busiest: { date: string; count: number } | null;
  weekdays: number[];
  hours: number[] | null;
  languages: Language[] | null;
  dormant: { from: string; to: string; weeks: number; contributions: number } | null;
  weeks: CalendarDay[][];
  sources: { calendar: 'public'; totals: 'public' | 'private-aggregate'; aggregateSyncedAt: string | null };
}

export const BUSY_WEEK = 10;

const LEVEL_BY_NAME: Record<string, Level> = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const LEVEL_BY_COLOR: Record<string, Level> = { '#ebedf0': 0, '#9be9a8': 1, '#40c463': 2, '#30a14e': 3, '#216e39': 4 };

function levelOf(day: CalendarInputDay): Level {
  if (day.contributionLevel && day.contributionLevel in LEVEL_BY_NAME) return LEVEL_BY_NAME[day.contributionLevel] ?? 0;
  return LEVEL_BY_COLOR[(day.color ?? '').toLowerCase()] ?? 0;
}

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export function mergeCalendars(calendars: YearCalendar[], from: string, to: string): CalendarDay[] {
  const byDate = new Map<string, CalendarDay>();
  for (const calendar of calendars) {
    for (const week of calendar.weeks) {
      for (const day of week.contributionDays) {
        if (day.date < from || day.date > to) continue;
        const seen = byDate.get(day.date);
        if (seen && seen.count >= day.contributionCount) continue;
        byDate.set(day.date, { date: day.date, count: day.contributionCount, level: levelOf(day), weekday: weekdayOf(day.date) });
      }
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function streaksOf(days: CalendarDay[]): Streaks {
  let longest: Streaks['longest'] = { length: 0, from: null, to: null };
  let run = 0;
  let runFrom: string | null = null;
  for (const day of days) {
    if (day.count > 0) {
      run += 1;
      runFrom = run === 1 ? day.date : runFrom;
      if (run > longest.length) longest = { length: run, from: runFrom, to: day.date };
    } else {
      run = 0;
      runFrom = null;
    }
  }
  let index = days.length - 1;
  if (index >= 0 && days[index]?.count === 0) index -= 1;
  let current = 0;
  while (index >= 0 && (days[index]?.count ?? 0) > 0) {
    current += 1;
    index -= 1;
  }
  const lastActive = [...days].reverse().find((day) => day.count > 0)?.date ?? null;
  return { current, longest, lastActive };
}

function weeksOf(days: CalendarDay[]): CalendarDay[][] {
  const weeks: CalendarDay[][] = [];
  for (const day of days) {
    if (weeks.length === 0 || day.weekday === 0) weeks.push([]);
    weeks[weeks.length - 1]?.push(day);
  }
  return weeks;
}

function splitDormant(weeks: CalendarDay[][]): { dormant: Snapshot['dormant']; weeks: CalendarDay[][] } {
  const total = (week: CalendarDay[]) => week.reduce((sum, day) => sum + day.count, 0);
  const firstBusy = weeks.findIndex((week) => total(week) >= BUSY_WEEK);
  if (firstBusy <= 0) return { dormant: null, weeks };
  const leading = weeks.slice(0, firstBusy);
  return {
    dormant: {
      from: leading[0]?.[0]?.date ?? '',
      to: leading.at(-1)?.at(-1)?.date ?? '',
      weeks: leading.length,
      contributions: leading.reduce((sum, week) => sum + total(week), 0),
    },
    weeks: weeks.slice(firstBusy),
  };
}

const LEVELS: [number, string][] = [[1, 'S'], [12.5, 'A+'], [25, 'A'], [37.5, 'A-'], [50, 'B+'], [62.5, 'B'], [75, 'B-'], [87.5, 'C+'], [100, 'C']];

export function rankOf(input: RankInput): { level: string; percentile: number } {
  const exponential = (x: number) => 1 - 2 ** -x;
  const logNormal = (x: number) => x / (1 + x);
  const parts: [number, number][] = [
    [2, exponential(input.commits / 1000)],
    [3, exponential(input.pullRequests / 50)],
    [1, exponential(input.issues / 25)],
    [1, exponential(input.reviews / 2)],
    [4, logNormal(input.stars / 50)],
    [1, logNormal(input.followers / 10)],
  ];
  const weight = parts.reduce((sum, [w]) => sum + w, 0);
  const percentile = 100 * (1 - parts.reduce((sum, [w, v]) => sum + w * v, 0) / weight);
  const level = LEVELS.find(([edge]) => percentile <= edge)?.[1] ?? 'C';
  return { level, percentile };
}

const TIERS = ['C', 'B', 'A', 'AA', 'AAA', 'S', 'SS', 'SSS'];
const TROPHY_EDGES: [string, keyof RankInput, number[]][] = [
  ['Commits', 'commits', [1, 10, 50, 100, 200, 500, 1000, 2000]],
  ['PRs', 'pullRequests', [1, 10, 20, 50, 100, 200, 500, 1000]],
  ['Issues', 'issues', [1, 10, 20, 50, 100, 200, 500, 1000]],
  ['Reviews', 'reviews', [1, 5, 10, 20, 50, 100, 200, 500]],
  ['Followers', 'followers', [1, 5, 10, 20, 50, 100, 200, 500]],
  ['Stars', 'stars', [1, 10, 30, 50, 100, 200, 500, 1000]],
];

export function trophiesOf(input: { [K in keyof RankInput]: number | null }): Trophy[] {
  return TROPHY_EDGES.map(([name, key, edges]) => {
    const value = input[key];
    const reached = value === null ? -1 : edges.reduce((best, edge, i) => (value >= edge ? i : best), -1);
    return { name, value, tier: reached < 0 ? '—' : (TIERS[reached] ?? '—'), step: reached + 1, of: TIERS.length };
  });
}

export function buildSnapshot(input: { profile: PublicProfile; calendars: YearCalendar[]; aggregate: PrivateAggregate | null; today: string }): Snapshot {
  const { profile, aggregate, today } = input;
  const joined = profile.createdAt.slice(0, 10);
  const days = mergeCalendars(input.calendars, joined, today);
  const { dormant, weeks } = splitDormant(weeksOf(days));
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  for (const day of days) weekdays[day.weekday] = (weekdays[day.weekday] ?? 0) + day.count;
  const busiest = days.reduce<CalendarDay | null>((best, day) => (day.count > (best?.count ?? 0) ? day : best), null);
  const counts = aggregate ?? profile;
  const totals: Snapshot['totals'] = {
    contributions: days.reduce((sum, day) => sum + day.count, 0),
    activeDays: days.filter((day) => day.count > 0).length,
    days: days.length,
    commits: aggregate?.commits ?? profile.commits ?? null,
    nonMergeCommits: aggregate?.nonMergeCommits ?? null,
    pullRequests: counts.pullRequests,
    merged: counts.merged,
    issues: counts.issues,
    reviews: counts.reviews,
    stars: profile.stars,
    followers: profile.followers,
    repositories: profile.repositories,
    repositoriesTouched: aggregate?.repositories ?? null,
  };
  const scored = { commits: totals.commits, pullRequests: totals.pullRequests, issues: totals.issues, reviews: totals.reviews, stars: totals.stars, followers: totals.followers };
  return {
    login: profile.login,
    createdAt: profile.createdAt,
    today,
    totals,
    rank: rankOf({ ...scored, commits: scored.commits ?? 0 }),
    trophies: trophiesOf(scored),
    streak: streaksOf(days),
    busiest: busiest ? { date: busiest.date, count: busiest.count } : null,
    weekdays,
    hours: aggregate ? [...aggregate.hours] : null,
    languages: aggregate ? aggregate.languages.map((language) => ({ ...language })) : null,
    dormant,
    weeks,
    sources: { calendar: 'public', totals: aggregate ? 'private-aggregate' : 'public', aggregateSyncedAt: aggregate?.syncedAt ?? null },
  };
}
