import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PROFILE_VIEW, shotOptions } from './shot.ts';

test('a normal visit is not a shot', () => {
  assert.equal(shotOptions(new URLSearchParams('mode=night&hold')), null);
});

test('a shot defaults to twice the pixels, the audience app and the profile framing', () => {
  assert.deepEqual(shotOptions(new URLSearchParams('shot')), { ratio: 2, app: 'audience', view: PROFILE_VIEW });
});

test('a shot takes its pixel ratio, app and framing from the address', () => {
  const shot = shotOptions(new URLSearchParams('shot&ratio=3&app=radio&view=1,2,3,4,5,6,30'));
  assert.deepEqual(shot, { ratio: 3, app: 'radio', view: { position: [1, 2, 3], target: [4, 5, 6], fov: 30 } });
});

test('a shot ignores an unknown app, a broken framing and keeps the pixel ratio between one and four', () => {
  assert.deepEqual(shotOptions(new URLSearchParams('shot&ratio=9&app=doom&view=1,2,x')), { ratio: 4, app: 'audience', view: PROFILE_VIEW });
  assert.equal(shotOptions(new URLSearchParams('shot&ratio=0.2'))?.ratio, 1);
  assert.equal(shotOptions(new URLSearchParams('shot&ratio=abc'))?.ratio, 2);
});
