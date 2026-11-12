import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cycleHue, hueToRgb, keyAmounts, pressAmount, typingStrokes } from './animation.ts';

test('the hue wheel passes through red, green and blue and wraps around', () => {
  assert.deepEqual(hueToRgb(0), [1, 0, 0]);
  assert.deepEqual(hueToRgb(1 / 3).map((value) => Math.round(value)), [0, 1, 0]);
  assert.deepEqual(hueToRgb(2 / 3).map((value) => Math.round(value)), [0, 0, 1]);
  assert.deepEqual(hueToRgb(1), hueToRgb(0));
  assert.deepEqual(hueToRgb(-0.25), hueToRgb(0.75));
});

test('the colour cycle repeats every period and keeps each light offset', () => {
  assert.equal(cycleHue(0, 0.25, 6), 0.25);
  assert.equal(cycleHue(6, 0.25, 6), 0.25);
  assert.equal(cycleHue(3, 0, 6), 0.5);
});

test('a key goes down fast, comes back up and then rests', () => {
  assert.equal(pressAmount(-1), 0);
  assert.equal(pressAmount(0.05), 1);
  assert.ok(pressAmount(0.025) > 0.4 && pressAmount(0.025) < 0.6);
  assert.ok(pressAmount(0.1) > 0 && pressAmount(0.1) < 1);
  assert.equal(pressAmount(0.5), 0);
});

test('typing presses the right keys in order and loops', () => {
  const strokes = typingStrokes('Ba o', 0.2);
  assert.deepEqual(strokes.map((stroke) => stroke.key), ['b', 'a', 'space', 'o']);
  const down = (seconds: number, key: string): number => keyAmounts(strokes, 2, seconds).get(key) ?? 0;
  assert.ok(down(0.05, 'b') > 0.99);
  assert.ok(down(0.25, 'a') > 0.99);
  assert.equal(down(0.25, 'b'), 0);
  assert.ok(down(2.05, 'b') > 0.99);
  assert.ok(down(0.45, 'space') > 0.99);
  assert.equal(down(0.45, 'o'), 0);
});
