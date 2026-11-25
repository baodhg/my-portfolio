import assert from 'node:assert/strict';
import { test } from 'node:test';

import { captureUrl, isFresh, loopFrames, profileFiles } from './profile-room.mjs';

test('each mode gets a moving picture and a still one', () => {
  assert.deepEqual(profileFiles('night'), { animated: 'room-night.webp', still: 'room-night-still.webp' });
  assert.deepEqual(profileFiles('day'), { animated: 'room-day.webp', still: 'room-day-still.webp' });
});

test('the capture page asks for a shot in the chosen mode, with an optional framing', () => {
  assert.equal(captureUrl('https://baodhg.id.vn/', 'night'), 'https://baodhg.id.vn/?shot&mode=night');
  assert.equal(captureUrl('http://localhost:5191', 'day', '1,2,3,4,5,6,30'), 'http://localhost:5191/?shot&mode=day&view=1,2,3,4,5,6,30');
});

test('the loop renders a little extra and fades the tail into the head so it repeats without a jump', () => {
  const frames = loopFrames(6, 2);
  assert.equal(frames.length, 6);
  assert.deepEqual(frames[0], { from: 2, into: null, weight: 0 });
  assert.deepEqual(frames[3], { from: 5, into: null, weight: 0 });
  assert.deepEqual(frames[4], { from: 6, into: 0, weight: 1 / 2 });
  assert.deepEqual(frames[5], { from: 7, into: 1, weight: 1 });
});

test('the last output frame equals the frame just before the first, so the seam is one ordinary step', () => {
  const frames = loopFrames(120, 12);
  const last = frames.at(-1);
  assert.equal(last.weight, 1);
  assert.equal(last.into + 1, frames[0].from);
});

test('numbers synced within a day and a half are fresh enough to publish', () => {
  const now = new Date('2026-11-25T03:00:00Z');
  assert.equal(isFresh('2026-11-25T02:40:00Z', now), true);
  assert.equal(isFresh('2026-11-23T14:00:00Z', now), false);
  assert.equal(isFresh('not a date', now), false);
  assert.equal(isFresh(undefined, now), false);
});
