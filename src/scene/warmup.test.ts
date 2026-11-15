import assert from 'node:assert/strict';
import { test } from 'node:test';

import { firstPixelRatio, materialBatches, nextPixelRatio } from './warmup.ts';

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

test('a slow frame steps the pixel ratio down one notch at a time, never below one', () => {
  assert.equal(nextPixelRatio(2, 30), 1.5);
  assert.equal(nextPixelRatio(1.5, 30), 1);
  assert.equal(nextPixelRatio(1.25, 30), 1);
  assert.equal(nextPixelRatio(1, 30), 1);
});
