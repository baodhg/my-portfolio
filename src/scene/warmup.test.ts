import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createRatioGovernor, createSteadyWatch, firstPixelRatio, materialBatches, nextPixelRatio } from './warmup.ts';

test('every material is compiled once, by the first mesh that uses it', () => {
  const meshes = [
    { name: 'desk', materials: ['wood'] },
    { name: 'drawer', materials: ['wood'] },
    { name: 'monitor', materials: ['plastic', 'screen'] },
    { name: 'bezel', materials: ['plastic'] },
    { name: 'lamp', materials: ['metal'] },
  ];
  const batches = materialBatches(meshes, (mesh) => mesh.materials, 2);
  assert.deepEqual(
    batches.map((batch) => batch.map((mesh) => mesh.name)),
    [['desk', 'monitor'], ['lamp']],
  );
});

test('a mesh that brings one new material among known ones is still compiled', () => {
  const meshes = [
    { name: 'a', materials: ['x'] },
    { name: 'b', materials: ['x', 'y'] },
  ];
  assert.deepEqual(materialBatches(meshes, (mesh) => mesh.materials, 8).flat().map((mesh) => mesh.name), ['a', 'b']);
});

test('no meshes gives no batches', () => {
  assert.deepEqual(materialBatches([], () => [], 4), []);
});

test('the first pixel ratio follows the screen but never goes above two', () => {
  assert.equal(firstPixelRatio(3), 2);
  assert.equal(firstPixelRatio(1.25), 1.25);
  assert.equal(firstPixelRatio(1), 1);
});

test('a fast frame keeps the pixel ratio', () => {
  assert.equal(nextPixelRatio(2, 8), 2);
  assert.equal(nextPixelRatio(1.25, 15), 1.25);
});

test('a slow frame lowers the pixel ratio in eighths, as far as the frame cost asks, never below one', () => {
  assert.equal(nextPixelRatio(1.5, 24), 1.25);
  assert.equal(nextPixelRatio(1.5, 21), 1.375);
  assert.equal(nextPixelRatio(2, 80), 1);
  assert.equal(nextPixelRatio(1.125, 21), 1);
  assert.equal(nextPixelRatio(1, 30), 1);
});

test('a pixel ratio that does not fall on an eighth is rounded down to one', () => {
  assert.equal(nextPixelRatio(1.3, 21), 1.25);
});

const frames = (governor: ReturnType<typeof createRatioGovernor>, ms: number, count: number) => {
  let changed: number | null = null;
  for (let i = 0; i < count; i++) changed = governor.sample(ms) ?? changed;
  return changed;
};

test('the running scene drops one eighth once most of the last two seconds were slow', () => {
  const governor = createRatioGovernor(1.5);
  assert.equal(frames(governor, 16.7, 400), null);
  assert.equal(frames(governor, 26, 89), null);
  assert.equal(frames(governor, 26, 1), 1.375);
  assert.equal(governor.ratio, 1.375);
});

test('a few slow frames, or a tab that was hidden, do not lower the pixel ratio', () => {
  const governor = createRatioGovernor(1.5);
  for (let i = 0; i < 600; i++) assert.equal(governor.sample(i % 10 === 0 ? 40 : 16.7), null);
  assert.equal(frames(governor, 900, 200), null);
  assert.equal(governor.ratio, 1.5);
});

test('the running scene never goes below one', () => {
  const governor = createRatioGovernor(1);
  assert.equal(frames(governor, 40, 1000), null);
  assert.equal(governor.ratio, 1);
});

test('the room counts as steady after a run of smooth frames, and a hitch starts the count again', () => {
  const watch = createSteadyWatch({ frames: 3, maxMs: 2000 });
  assert.equal(watch.sample(16, 16), false);
  assert.equal(watch.sample(40, 56), false);
  assert.equal(watch.sample(16, 72), false);
  assert.equal(watch.sample(16, 88), false);
  assert.equal(watch.sample(16, 104), true);
});

test('a slow machine still gets the projector after the time limit', () => {
  const watch = createSteadyWatch({ frames: 30, maxMs: 2000 });
  assert.equal(watch.sample(40, 1000), false);
  assert.equal(watch.sample(40, 2001), true);
});
