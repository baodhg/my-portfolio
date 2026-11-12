import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createBrain, planPath, turnToward } from './mascot.ts';
import type { Attention, Brain, Pose, Spot, Terrain } from './mascot.ts';

const DESK = 1;
const SEAT = 0.75;
const START: Spot = { x: 0, y: DESK, z: 0 };

const within = (value: number, low: number, high: number): boolean => value >= low - 1e-9 && value <= high + 1e-9;

const room: Terrain = {
  probe(x, z) {
    if (within(x, 0.3, 0.35) && within(z, -0.3, 0.3)) return { ground: null, top: 1.4 };
    if (within(x, -0.5, 0.5) && within(z, -0.3, 0.3)) return { ground: DESK, top: DESK };
    if (within(x, -0.2, 0.2) && within(z, 0.55, 0.95)) return { ground: SEAT, top: SEAT };
    return { ground: null, top: 0 };
  },
};

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function run(brain: Brain, seconds: number, attention: Attention, each: (pose: Pose) => void = () => {}): Pose {
  let pose = brain.step(0, attention);
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) {
    pose = brain.step(1 / 60, attention);
    each(pose);
  }
  return pose;
}

function supported(pose: Pose): void {
  if (pose.y - pose.ground > 0.03) return;
  const ground = room.probe(pose.x, pose.z).ground;
  assert.ok(ground !== null, `standing over nothing at ${pose.x.toFixed(3)}, ${pose.z.toFixed(3)}`);
  assert.ok(Math.abs(ground - pose.ground) < 0.02);
}

test('a path across one surface is walked', () => {
  const legs = planPath(room, START, -0.4, 0.2);
  assert.deepEqual(legs.map((leg) => leg.kind), ['walk']);
});

test('a gap between surfaces is crossed with a jump that lands on the lower one', () => {
  const legs = planPath(room, START, 0, 0.75);
  assert.deepEqual(legs.map((leg) => leg.kind), ['walk', 'jump', 'walk']);
  assert.equal(legs[1]?.to.y, SEAT);
  assert.ok((legs[1]?.rise ?? 0) > DESK - SEAT);
});

test('a tall obstacle stops the path instead of being walked through', () => {
  const legs = planPath(room, START, 0.45, 0);
  const end = legs.at(-1)?.to ?? START;
  assert.ok(end.x < 0.3);
});

test('the mascot chases a pointer and arrives excited', () => {
  const brain = createBrain({ terrain: room, start: START, roamRadius: 0.4, random: seeded(1) });
  const pose = run(brain, 3, { kind: 'point', x: -0.35, z: 0.15 }, supported);
  assert.ok(Math.hypot(pose.x + 0.35, pose.z - 0.15) < 0.03);
  assert.equal(pose.face === 'happy' || pose.face === 'sleepy', true);
});

test('chasing onto the chair jumps and never runs through the air', () => {
  const brain = createBrain({ terrain: room, start: START, roamRadius: 0.4, random: seeded(2) });
  let highest = 0;
  const pose = run(brain, 4, { kind: 'point', x: 0, z: 0.75 }, (each) => {
    supported(each);
    highest = Math.max(highest, each.y);
  });
  assert.equal(pose.ground, SEAT);
  assert.ok(highest > DESK + 0.05);
});

test('it can jump back up from the chair to the desk', () => {
  const brain = createBrain({ terrain: room, start: { x: 0, y: SEAT, z: 0.75 }, roamRadius: 0.4, random: seeded(4) });
  const pose = run(brain, 4, { kind: 'point', x: 0, z: 0 }, supported);
  assert.equal(pose.ground, DESK);
  assert.ok(Math.hypot(pose.x, pose.z) < 0.03);
});

test('activity on a screen sends it beside the keyboard to look up', () => {
  const brain = createBrain({ terrain: room, start: { x: -0.4, y: DESK, z: -0.2 }, roamRadius: 0.4, watchSpots: [{ x: 0.1, z: 0.1 }], random: seeded(3) });
  const pose = run(brain, 4, { kind: 'screen', x: 0.1, z: -2 }, supported);
  assert.ok(Math.hypot(pose.x - 0.1, pose.z - 0.1) < 0.03);
  assert.ok(pose.pitch < -0.2);
  assert.ok(Math.abs(Math.abs(turnToward(0, pose.yaw, 1)) - Math.PI) < 0.05);
});

test('left alone it keeps moving and stays on solid ground', () => {
  const brain = createBrain({ terrain: room, start: START, roamRadius: 0.45, perches: [{ x: 0, z: 0.75 }], random: seeded(7) });
  let travelled = 0;
  let last: Pose | null = null;
  let seated = false;
  run(brain, 90, null, (pose) => {
    supported(pose);
    if (last) travelled += Math.hypot(pose.x - last.x, pose.z - last.z);
    if (pose.ground === SEAT) seated = true;
    last = pose;
  });
  assert.ok(travelled > 6);
  assert.ok(seated);
});
