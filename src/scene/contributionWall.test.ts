import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PANEL, cellDepth, wallCells, wallGrid } from './contributionWall.ts';

const day = (date: string, count: number, level: 0 | 1 | 2 | 3 | 4) => ({ date, count, level });
const WEEKS = [
  [day('2025-07-06', 0, 0), day('2025-07-07', 3, 1), day('2025-07-08', 40, 4)],
  [day('2025-07-13', 1, 1), day('2025-07-14', 0, 0)],
];

test('spreads the weeks across the panel after a five column gap for the dormant years', () => {
  const grid = wallGrid(WEEKS.length);
  assert.ok(Math.abs(grid.pitch - (PANEL.width - 0.092) / (WEEKS.length + 5 - 1)) < 1e-12);
  assert.ok(Math.abs(grid.columnX(0) - (PANEL.left + 0.04 + grid.cell / 2 + 5 * grid.pitch)) < 1e-12);
  const full = wallGrid(73);
  assert.ok(full.columnX(72) + full.cell / 2 <= PANEL.left + PANEL.width - 0.04 + 0.001);
  assert.ok(Math.abs(grid.top - (PANEL.low + PANEL.height - 0.168)) < 1e-12);
});

test('places each day by week column and weekday row, deeper for busier days', () => {
  const cells = wallCells(WEEKS);
  const grid = wallGrid(WEEKS.length);
  assert.equal(cells.length, 5);
  const tuesday = cells.find((cell) => cell.date === '2025-07-08');
  assert.ok(tuesday);
  assert.ok(Math.abs(tuesday.x - grid.columnX(0)) < 1e-12);
  assert.ok(Math.abs(tuesday.height - (grid.top - 2 * grid.pitch)) < 1e-12);
  assert.equal(tuesday.depth, cellDepth(4, false));
  assert.ok(cellDepth(0, false) < cellDepth(1, false) && cellDepth(3, false) < cellDepth(4, false));
});

test('today stands out further than any other day', () => {
  const cells = wallCells(WEEKS);
  const today = cells.find((cell) => cell.today);
  assert.equal(today?.date, '2025-07-14');
  assert.ok(cells.every((cell) => cell.today || cell.depth < (today?.depth ?? 0)));
});
