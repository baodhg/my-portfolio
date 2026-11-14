import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CARS, LANES, createTraffic, sightline } from './traffic.ts';

test('a point straight ahead of the viewpoint sits on the centre line below the horizon', () => {
  const seen = sightline([60, 0, 2.8]);
  assert.equal(seen.longitude, 0);
  assert.ok(seen.latitude < 0);
});

test('the lanes carry exactly as many cars as the shader draws', () => {
  assert.equal(LANES.reduce((total, lane) => total + lane.cars, 0), CARS);
});

test('every car moves along its lane as time passes', () => {
  const traffic = createTraffic();
  traffic.update(0);
  const before = Array.from(traffic.at);
  traffic.update(2);
  const moved = before.filter((value, index) => index % 4 === 0 && value !== traffic.at[index]).length;
  assert.equal(moved, CARS);
});

test('a car passing under the bridge approach is not drawn', () => {
  const traffic = createTraffic();
  let hiddenOnce = false;
  for (let seconds = 0; seconds < 160 && !hiddenOnce; seconds += 0.5) {
    traffic.update(seconds);
    hiddenOnce = traffic.tone[3] === 0;
  }
  assert.ok(hiddenOnce);
});
