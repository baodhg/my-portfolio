import assert from 'node:assert/strict';
import { test } from 'node:test';

import { OPENING_START, openingDistance } from './opening.ts';

const ORBIT_LIMIT = 1.25;

test('the opening starts drawn back but inside the orbit limit', () => {
  assert.equal(openingDistance(0), OPENING_START);
  assert.ok(OPENING_START > 1);
  assert.ok(OPENING_START <= ORBIT_LIMIT);
});

test('the opening lands exactly on the home distance', () => {
  assert.equal(openingDistance(1), 1);
});

test('the camera only ever moves in, never back out or past home', () => {
  let previous = openingDistance(0);
  for (let step = 1; step <= 100; step++) {
    const current = openingDistance(step / 100);
    assert.ok(current <= previous);
    assert.ok(current >= 1);
    previous = current;
  }
});

test('time outside the opening is held at its ends', () => {
  assert.equal(openingDistance(-1), OPENING_START);
  assert.equal(openingDistance(2), 1);
});
