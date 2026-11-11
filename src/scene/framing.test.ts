import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_DISTANCE_FACTOR, MAX_VERTICAL_FOV, frameFor } from './framing.ts';

const BASE_FOV = 22.9;

function visibleWidthAtTarget(aspect: number): number {
  const { distanceFactor, verticalFov } = frameFor(aspect, BASE_FOV);
  return 2 * distanceFactor * Math.tan((verticalFov * Math.PI) / 360) * aspect;
}

test('wide screens keep the baked camera untouched', () => {
  assert.deepEqual(frameFor(16 / 9, BASE_FOV), { distanceFactor: 1, verticalFov: BASE_FOV });
});

test('a phone in portrait frames the desk tighter than a wide screen but keeps it whole', () => {
  const ratio = visibleWidthAtTarget(390 / 844) / visibleWidthAtTarget(1.45);
  assert.ok(ratio > 0.55 && ratio < 0.75, String(ratio));
});

test('the camera never leaves the backdrop or turns into a fisheye', () => {
  for (const aspect of [0.3, 0.46, 0.75, 1, 1.45, 2.4]) {
    const { distanceFactor, verticalFov } = frameFor(aspect, BASE_FOV);
    assert.ok(distanceFactor <= MAX_DISTANCE_FACTOR);
    assert.ok(verticalFov <= MAX_VERTICAL_FOV);
  }
});
