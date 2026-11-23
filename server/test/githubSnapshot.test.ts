import { describe, expect, it } from 'vitest';
import { buildSnapshot, mergeCalendars, rankOf, streaksOf, trophiesOf, type PrivateAggregate, type PublicProfile, type YearCalendar } from '../src/modules/github/snapshot.ts';
import aggregateFixture from './fixtures/github/aggregate.json';
import calendarsFixture from './fixtures/github/calendars.json';
import profileFixture from './fixtures/github/profile.json';

const calendars = calendarsFixture as YearCalendar[];
const profile = profileFixture as PublicProfile;
const aggregate = aggregateFixture as PrivateAggregate;
const TODAY = '2026-11-23';

const day = (date: string, contributionCount: number) => ({ date, contributionCount, color: contributionCount ? '#40c463' : '#ebedf0' });

describe('mergeCalendars', () => {
  it('keeps each date once, inside the account lifetime, in order', () => {
    const days = mergeCalendars(
      [
        { weeks: [{ contributionDays: [day('2024-12-31', 2), day('2025-01-01', 3)] }] },
        { weeks: [{ contributionDays: [day('2024-12-30', 9), day('2025-01-01', 3), day('2025-01-02', 1)] }] },
      ],
      '2024-12-31',
      '2025-01-01',
    );
    expect(days.map((d) => [d.date, d.count])).toEqual([['2024-12-31', 2], ['2025-01-01', 3]]);
  });

  it('keeps the real count when a year-edge padding day reports zero, whichever calendar comes first', () => {
    const real = { weeks: [{ contributionDays: [day('2025-01-01', 7)] }] };
    const padding = { weeks: [{ contributionDays: [day('2025-01-01', 0)] }] };
    expect(mergeCalendars([padding, real], '2025-01-01', '2025-01-01')[0]).toMatchObject({ count: 7, level: 2 });
    expect(mergeCalendars([real, padding], '2025-01-01', '2025-01-01')[0]).toMatchObject({ count: 7, level: 2 });
  });

  it('reads the level from contributionLevel when GitHub sends it, else from the colour', () => {
    const days = mergeCalendars([{ weeks: [{ contributionDays: [{ date: '2025-01-01', contributionCount: 4, contributionLevel: 'THIRD_QUARTILE' }, { date: '2025-01-02', contributionCount: 1, color: '#9be9a8' }] }] }], '2025-01-01', '2025-01-02');
    expect(days.map((d) => d.level)).toEqual([3, 1]);
  });
});

describe('streaksOf', () => {
  it('reports the last active day when the current streak is broken', () => {
    const days = mergeCalendars([{ weeks: [{ contributionDays: [day('2025-01-01', 1), day('2025-01-02', 1), day('2025-01-03', 0), day('2025-01-04', 0)] }] }], '2025-01-01', '2025-01-04');
    expect(streaksOf(days)).toEqual({ current: 0, longest: { length: 2, from: '2025-01-01', to: '2025-01-02' }, lastActive: '2025-01-02' });
  });

  it('still counts the streak when today has no contribution yet', () => {
    const days = mergeCalendars([{ weeks: [{ contributionDays: [day('2025-01-01', 0), day('2025-01-02', 2), day('2025-01-03', 0)] }] }], '2025-01-01', '2025-01-03');
    expect(streaksOf(days).current).toBe(1);
  });
});

describe('buildSnapshot over the real account', () => {
  const snapshot = buildSnapshot({ profile, calendars, aggregate, today: TODAY });

  it('counts every contribution since the account was created', () => {
    expect(snapshot.totals.contributions).toBe(27_798);
    expect(snapshot.totals.activeDays).toBe(437);
    expect(snapshot.totals.days).toBe(1_260);
  });

  it('folds the quiet start into one dormant stretch and keeps whole weeks after it', () => {
    expect(snapshot.dormant).toEqual({ from: '2023-06-13', to: '2025-07-05', weeks: 108, contributions: 11 });
    expect(snapshot.weeks).toHaveLength(73);
    expect(snapshot.weeks[0]?.[0]).toMatchObject({ date: '2025-07-06' });
    expect(snapshot.weeks.at(-1)?.at(-1)).toMatchObject({ date: TODAY });
    expect(snapshot.weeks.slice(0, -1).every((week) => week.length === 7)).toBe(true);
  });

  it('finds the streaks, busiest day and weekday totals', () => {
    expect(snapshot.streak).toEqual({ current: 0, longest: { length: 135, from: '2026-05-25', to: '2026-10-06' }, lastActive: '2026-11-21' });
    expect(snapshot.busiest).toEqual({ date: '2026-09-25', count: 515 });
    expect(snapshot.weekdays).toEqual([2123, 4259, 4135, 4076, 4780, 4919, 3506]);
  });

  it('ranks and awards trophies from the private aggregate totals', () => {
    expect(snapshot.rank.level).toBe('A-');
    expect(snapshot.rank.percentile).toBeCloseTo(33.85, 2);
    expect(snapshot.trophies.map((t) => `${t.name}:${t.tier}`)).toEqual(['Commits:SSS', 'PRs:SSS', 'Issues:SSS', 'Reviews:A', 'Followers:B', 'Stars:C']);
    expect(snapshot.totals).toMatchObject({ commits: 17_484, pullRequests: 4_533, merged: 4_429, issues: 1_395, reviews: 15, stars: 9, followers: 5, repositories: 8 });
    expect(snapshot.hours).toHaveLength(24);
    expect(snapshot.hours?.indexOf(Math.max(...(snapshot.hours ?? [])))).toBe(16);
    expect(snapshot.languages?.[0]).toMatchObject({ name: 'TypeScript' });
    expect(snapshot.sources).toEqual({ calendar: 'public', totals: 'private-aggregate', aggregateSyncedAt: '2026-11-23T02:00:00Z' });
  });

  it('falls back to public counts when the private job has not reported yet', () => {
    const open = buildSnapshot({ profile, calendars, aggregate: null, today: TODAY });
    expect(open.totals).toMatchObject({ commits: null, pullRequests: 625, merged: 576, issues: 484, reviews: 14 });
    expect(open.hours).toBeNull();
    expect(open.languages).toBeNull();
    expect(open.sources).toEqual({ calendar: 'public', totals: 'public', aggregateSyncedAt: null });
    expect(open.trophies.find((t) => t.name === 'Commits')).toMatchObject({ value: null, tier: '—', step: 0 });
  });
});

describe('rankOf and trophiesOf', () => {
  it('maps a percentile to the github-readme-stats levels', () => {
    expect(rankOf({ commits: 0, pullRequests: 0, issues: 0, reviews: 0, stars: 0, followers: 0 }).level).toBe('C');
    expect(rankOf({ commits: 100_000, pullRequests: 100_000, issues: 100_000, reviews: 100_000, stars: 1e9, followers: 1e9 }).level).toBe('S');
  });

  it('gives no tier below the first threshold', () => {
    expect(trophiesOf({ commits: 0, pullRequests: 0, issues: 0, reviews: 0, stars: 0, followers: 0 })[0]).toMatchObject({ tier: '—', step: 0, of: 8 });
  });
});
