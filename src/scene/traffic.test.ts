import assert from 'node:assert/strict';
import { test } from 'node:test';

import view from '../../assets/view.json' with { type: 'json' };
import { CARS, LANES, createTraffic, sightline } from './traffic.ts';

test('a point straight ahead of the viewpoint sits on the centre line below the horizon', () => {
  const seen = sightline([view.eye[0] ?? 0, 0, 2.8]);
  assert.equal(seen.longitude, 0);
  assert.ok(seen.latitude < 0);
});

test('road lanes run where the rendered road is painted', () => {
  const roads = LANES.filter((lane) => lane.tier === 'near').map((lane) => lane.from[1]);
  assert.deepEqual(roads, view.roadLanes);
});

test('traffic keeps to the right on the riverside road', () => {
  for (const lane of LANES.filter((candidate) => candidate.tier === 'near')) {
    const eastbound = lane.to[0] > lane.from[0];
    assert.equal(eastbound, lane.from[1] < view.roadCentre);
  }
});

test('every vehicle moves along its lane as time passes', () => {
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
  for (let seconds = 0; seconds < 200 && !hiddenOnce; seconds += 0.5) {
    traffic.update(seconds);
    hiddenOnce = traffic.tone[3] === 0;
  }
  assert.ok(hiddenOnce);
});

test('vehicles are wide enough to read through the window', () => {
  const traffic = createTraffic();
  traffic.update(0);
  const nearest = LANES.findIndex((lane) => lane.tier === 'near');
  assert.equal(nearest, 0);
  const widths = Array.from({ length: 8 }, (_, index) => traffic.tone[index * 4 + 3] ?? 0).filter((width) => width > 0);
  assert.ok(Math.min(...widths) > 0.0018);
});
