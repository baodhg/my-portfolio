import assert from 'node:assert/strict';
import { test } from 'node:test';

import { OPENING_START, TURN_AZIMUTH, TURN_AZIMUTH_PORTRAIT, TURN_POLAR, openingDistance, turnAngle, turnAzimuth } from './opening.ts';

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

test('the projector turn starts where the viewer is and lands on the target', () => {
  assert.equal(turnAngle(0.2, TURN_AZIMUTH, 0), 0.2);
  assert.equal(turnAngle(0.2, TURN_AZIMUTH, 1), TURN_AZIMUTH);
  assert.equal(turnAngle(0.2, TURN_AZIMUTH, 5), TURN_AZIMUTH);
});

test('the projector turn never overshoots on the way', () => {
  let previous = turnAngle(0, TURN_AZIMUTH, 0);
  for (let step = 1; step <= 100; step++) {
    const current = turnAngle(0, TURN_AZIMUTH, step / 100);
    assert.ok(current >= previous && current <= TURN_AZIMUTH);
    previous = current;
  }
});

test('the projector turn stays inside the orbit the viewer can reach', () => {
  assert.ok(TURN_AZIMUTH <= 1.55);
  assert.ok(TURN_AZIMUTH_PORTRAIT <= 1.55);
  assert.ok(TURN_POLAR <= 0.42);
});

test('a tall screen turns further so the projector is not cut off at the edge', () => {
  assert.equal(turnAzimuth(1600 / 900), TURN_AZIMUTH);
  assert.equal(turnAzimuth(390 / 844), TURN_AZIMUTH_PORTRAIT);
  assert.ok(TURN_AZIMUTH_PORTRAIT > TURN_AZIMUTH);
});
