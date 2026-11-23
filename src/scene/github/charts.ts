import { shortDate } from '../../canvas/paint.ts';
import type { GithubDay, GithubLanguage, GithubSummary } from '../../github/summary.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type TileName = 'rank' | 'hero' | 'streak' | 'trophies' | 'languages' | 'code' | 'clock' | 'pulls';

const PLACEMENT: Record<TileName, [number, number, number, number]> = {
  rank: [0, 0, 3, 1],
  hero: [3, 0, 6, 2],
  streak: [9, 0, 3, 1],
  trophies: [0, 1, 3, 1],
  languages: [9, 1, 3, 1],
  code: [0, 2, 5, 1],
  clock: [5, 2, 3, 1],
  pulls: [8, 2, 4, 1],
};

export const HEADER_HEIGHT = 36;

export function bento(width: number, height: number, margin: number, gap: number): { top: number; column: number; row: number; tiles: Record<TileName, Box> } {
  const top = margin + HEADER_HEIGHT + gap;
  const column = (width - 2 * margin - 11 * gap) / 12;
  const row = (height - margin - top - 2 * gap) / 3;
  const cell = ([c, r, cs, rs]: [number, number, number, number]): Box => ({ x: margin + c * (column + gap), y: top + r * (row + gap), w: cs * column + (cs - 1) * gap, h: rs * row + (rs - 1) * gap });
  const tiles = Object.fromEntries(Object.entries(PLACEMENT).map(([name, place]) => [name, cell(place)])) as Record<TileName, Box>;
  return { top, column, row, tiles };
}

export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

export interface CubeCell extends GithubDay {
  week: number;
  row: number;
}

export function cubeCells(weeks: GithubDay[][]): CubeCell[] {
  const cells = weeks.flatMap((days, week) => days.map((day) => ({ ...day, week, row: weekdayOf(day.date) })));
  return cells.sort((p, q) => q.row - p.row || q.week - p.week);
}

export function donutArcs(languages: GithubLanguage[], gap: number): { start: number; end: number; color: string }[] {
  let angle = -Math.PI / 2;
  return languages.map((language) => {
    const sweep = language.share * Math.PI * 2;
    const start = angle + gap / 2;
    const end = angle + Math.max(sweep - gap / 2, gap / 2 + 0.001);
    angle += sweep;
    return { start, end, color: language.color };
  });
}

export function hourSegment(hour: number, gap: number): [number, number] {
  return [-Math.PI / 2 + (hour / 24) * Math.PI * 2 + gap, -Math.PI / 2 + ((hour + 1) / 24) * Math.PI * 2 - gap];
}

const NIGHT_HOURS = [22, 23, 0, 1, 2, 3];

export function nightShare(hours: number[]): number {
  const total = hours.reduce((sum, value) => sum + value, 0);
  return total === 0 ? 0 : NIGHT_HOURS.reduce((sum, hour) => sum + (hours[hour] ?? 0), 0) / total;
}

export function locTicks(peak: number): number[] {
  return [10_000, 50_000, 100_000].filter((tick) => tick <= peak);
}

export function ago(iso: string, now: Date): string {
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 60) return minutes <= 1 ? 'now' : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 7 ? `${days}d ago` : shortDate(iso);
}

export const STALE_HOURS = 36;

export function freshness(summary: Pick<GithubSummary, 'syncedAt' | 'sources'>, now: Date): 'live' | 'stale' {
  const oldest = Math.min(...[summary.syncedAt, summary.sources.aggregateSyncedAt].filter((value): value is string => !!value).map((value) => Date.parse(value)));
  return now.getTime() - oldest > STALE_HOURS * 3600_000 ? 'stale' : 'live';
}
