import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lightmapWeights, stepToward } from './transition.ts';

test('mix 0 shows only the day lightmap', () => {
  assert.deepEqual(lightmapWeights(0), { day: 1, night: 0 });
});

test('mix 1 shows only the night lightmap', () => {
  assert.deepEqual(lightmapWeights(1), { day: 0, night: 1 });
});

test('mix outside the range is clamped', () => {
  assert.deepEqual(lightmapWeights(-2), { day: 1, night: 0 });
  assert.deepEqual(lightmapWeights(3), { day: 0, night: 1 });
});

test('stepToward moves at a constant rate and never overshoots', () => {
  assert.equal(stepToward(0, 1, 0.5, 2), 0.25);
  assert.equal(stepToward(0.9, 1, 1, 2), 1);
  assert.equal(stepToward(0.2, 0, 1, 2), 0);
});
