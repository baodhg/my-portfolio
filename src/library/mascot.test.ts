import assert from 'node:assert/strict';
import { test } from 'node:test';

import { planRoutine, poseAt, turnToward } from './mascot.ts';
import type { Beat } from './mascot.ts';

const BEATS: Beat[] = [
  { kind: 'go', to: [0.16, 0] },
  { kind: 'watch', at: [0.16, -1], seconds: 2, face: 'focus' },
  { kind: 'go', to: [0, 0] },
  { kind: 'cheer', seconds: 1.2, face: 'happy' },
];

test('a routine loops back to where it started', () => {
  const routine = planRoutine(BEATS);
  const first = poseAt(routine, 0);
  const last = poseAt(routine, routine.seconds - 1e-6);
  assert.ok(Math.hypot(first.x - last.x, first.z - last.z) < 1e-3);
  assert.ok(Math.abs(turnToward(first.yaw, last.yaw, 1) - first.yaw) < 1e-3);
});

test('the mascot trots between stops and never sinks while moving', () => {
  const routine = planRoutine(BEATS);
  const watchStart = routine.segments[1]?.start ?? 0;
  const walking = poseAt(routine, 0.8);
  assert.ok(walking.x > 0 && walking.x < 0.16);
  assert.ok(Math.abs(Math.sin(walking.yaw) - 1) < 1e-6);
  for (let t = 0; t < watchStart; t += 0.01) assert.ok(poseAt(routine, t).lift >= 0);
});

test('watching turns to the target, leans back and looks focused', () => {
  const routine = planRoutine(BEATS);
  const watching = poseAt(routine, (routine.segments[1]?.start ?? 0) + 1);
  assert.equal(watching.face, 'focus');
  assert.ok(watching.pitch < -0.2);
  assert.ok(Math.abs(Math.abs(watching.yaw) - Math.PI) < 1e-6);
  assert.equal(watching.x, 0.16);
});

test('cheering hops in place with a happy face', () => {
  const routine = planRoutine(BEATS);
  const start = routine.segments[3]?.start ?? 0;
  let highest = 0;
  for (let t = start; t < start + 1.2; t += 0.01) highest = Math.max(highest, poseAt(routine, t).lift);
  assert.ok(highest > 0.015);
  assert.equal(poseAt(routine, start + 0.6).face, 'happy');
});

test('turning takes the short way round', () => {
  assert.ok(Math.abs(turnToward(3, -3, 1) - (Math.PI * 2 - 3)) < 1e-9);
  assert.equal(turnToward(0.2, 1, 0), 0.2);
});
