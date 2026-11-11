import assert from 'node:assert/strict';
import { test } from 'node:test';

import { smoothstep, stepToward } from './transition.ts';

test('stepToward moves at a constant rate and never overshoots', () => {
  assert.equal(stepToward(0, 1, 0.5, 2), 0.25);
  assert.equal(stepToward(0.9, 1, 1, 2), 1);
  assert.equal(stepToward(0.2, 0, 1, 2), 0);
});

test('smoothstep is pure day at 0, pure night at 1 and clamps outside', () => {
  assert.equal(smoothstep(0), 0);
  assert.equal(smoothstep(1), 1);
  assert.equal(smoothstep(0.5), 0.5);
  assert.equal(smoothstep(-2), 0);
  assert.equal(smoothstep(3), 1);
});
