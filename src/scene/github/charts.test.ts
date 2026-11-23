import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ago, bento, cubeCells, donutArcs, freshness, hourSegment, locTicks, nightShare, weekdayOf } from './charts.ts';

test('lays out the bento grid on 12 columns and 3 equal rows', () => {
  const grid = bento(1720, 818, 28, 16);
  assert.equal(grid.column, 124);
  assert.equal(grid.row, 226);
  assert.deepEqual(grid.tiles.rank, { x: 28, y: 80, w: 404, h: 226 });
  assert.deepEqual(grid.tiles.hero, { x: 448, y: 80, w: 824, h: 468 });
  assert.deepEqual(grid.tiles.streak, { x: 1288, y: 80, w: 404, h: 226 });
  assert.deepEqual(grid.tiles.trophies, { x: 28, y: 322, w: 404, h: 226 });
  assert.deepEqual(grid.tiles.languages, { x: 1288, y: 322, w: 404, h: 226 });
  assert.deepEqual(grid.tiles.code, { x: 28, y: 564, w: 684, h: 226 });
  assert.deepEqual(grid.tiles.clock, { x: 728, y: 564, w: 404, h: 226 });
  assert.deepEqual(grid.tiles.pulls, { x: 1148, y: 564, w: 544, h: 226 });
  for (const tile of Object.values(grid.tiles)) assert.ok(tile.x + tile.w <= 1720 - 28 && tile.y + tile.h <= 818 - 28);
});

test('reads the weekday from the date in UTC', () => {
  assert.equal(weekdayOf('2025-07-06'), 0);
  assert.equal(weekdayOf('2026-11-23'), 1);
});

test('draws calendar cubes from the back row to the front so nearer cubes cover farther ones', () => {
  const cells = cubeCells([[{ date: '2025-07-06', count: 1, level: 1 }, { date: '2025-07-07', count: 0, level: 0 }], [{ date: '2025-07-13', count: 2, level: 2 }]]);
  assert.deepEqual(cells.map((cell) => [cell.date, cell.week, cell.row]), [['2025-07-07', 0, 1], ['2025-07-13', 1, 0], ['2025-07-06', 0, 0]]);
});

test('splits a donut into arcs with a gap and never a negative sweep', () => {
  const arcs = donutArcs([{ name: 'A', color: '#111111', share: 0.75 }, { name: 'B', color: '#222222', share: 0.25 }, { name: 'C', color: '#333333', share: 0 }], 0.04);
  assert.equal(arcs.length, 3);
  assert.ok(Math.abs(arcs[0]!.start - (-Math.PI / 2 + 0.02)) < 1e-9);
  assert.ok(Math.abs(arcs[1]!.start - (-Math.PI / 2 + 1.5 * Math.PI + 0.02)) < 1e-9);
  for (const arc of arcs) assert.ok(arc.end > arc.start);
});

test('places each hour on a polar clock with midnight at the top', () => {
  const [start, end] = hourSegment(0, 0.035);
  assert.ok(Math.abs(start - (-Math.PI / 2 + 0.035)) < 1e-9);
  assert.ok(Math.abs(end - (-Math.PI / 2 + Math.PI / 12 - 0.035)) < 1e-9);
});

test('measures the share of commits made after 22:00 and before 04:00', () => {
  const hours = Array(24).fill(0);
  hours[23] = 1;
  hours[2] = 1;
  hours[12] = 2;
  assert.equal(nightShare(hours), 0.5);
  assert.equal(nightShare(Array(24).fill(0)), 0);
});

test('keeps only line-of-code ticks that fit under the peak week', () => {
  assert.deepEqual(locTicks(60_000), [10_000, 50_000]);
  assert.deepEqual(locTicks(5_000), []);
});

test('says how long ago something happened in short form', () => {
  const now = new Date('2026-11-23T12:00:00Z');
  assert.equal(ago('2026-11-23T11:59:40Z', now), 'now');
  assert.equal(ago('2026-11-23T11:48:00Z', now), '12m ago');
  assert.equal(ago('2026-11-23T07:00:00Z', now), '5h ago');
  assert.equal(ago('2026-11-21T12:00:00Z', now), '2d ago');
  assert.equal(ago('2026-11-01T12:00:00Z', now), 'Nov 1');
});

test('calls the data stale when the private totals are older than 36 hours', () => {
  const now = new Date('2026-11-24T12:00:00Z');
  assert.equal(freshness({ syncedAt: '2026-11-24T11:00:00Z', sources: { calendar: 'public', totals: 'private-aggregate', aggregateSyncedAt: '2026-11-23T02:00:00Z' } }, now), 'live');
  assert.equal(freshness({ syncedAt: '2026-11-24T11:00:00Z', sources: { calendar: 'public', totals: 'private-aggregate', aggregateSyncedAt: '2026-11-22T11:00:00Z' } }, now), 'stale');
  assert.equal(freshness({ syncedAt: '2026-11-22T11:00:00Z', sources: { calendar: 'public', totals: 'public', aggregateSyncedAt: null } }, now), 'stale');
});
