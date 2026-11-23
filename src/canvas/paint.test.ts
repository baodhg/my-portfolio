import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER, alpha, compact, joinedLabel, monthName, shade, shortDate } from './paint.ts';

test('formats big numbers the way the dashboard prints them', () => {
  assert.equal(NUMBER.format(27798), '27,798');
  assert.equal(compact(1_928_254), '1.93M');
  assert.equal(compact(12_400_000), '12.4M');
  assert.equal(compact(530_194), '530k');
  assert.equal(compact(17_484), '17.5k');
  assert.equal(compact(4_000), '4k');
  assert.equal(compact(-912), '912');
});

test('names months and the join date compactly', () => {
  assert.equal(shortDate('2026-09-25'), 'Sep 25');
  assert.equal(monthName('2026-01-04'), 'Jan ’26');
  assert.equal(monthName('2025-07-06'), 'Jul');
  assert.equal(joinedLabel('2023-06-13T07:15:58Z'), 'JUN ’23');
});

test('mixes colours for glows and cube faces', () => {
  assert.equal(alpha('#35d6ff', 0.5), 'rgba(53, 214, 255, 0.5)');
  assert.equal(shade('#808080', -0.5), 'rgb(64, 64, 64)');
  assert.equal(shade('#000000', 1), 'rgb(255, 255, 255)');
});
