import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DataTexture, FloatType, RGBAFormat } from 'three';

import { fitWidth, freeAfterUpload, lightmapLimit, PHONE_LIGHTMAP_SIZE, viewWidthLimit } from './memoryBudget.ts';

test('phones and tablets get lightmaps capped at 1024', () => {
  assert.equal(PHONE_LIGHTMAP_SIZE, 1024);
  assert.equal(lightmapLimit({ coarsePointer: true, deviceMemory: undefined }), 1024);
  assert.equal(lightmapLimit({ coarsePointer: false, deviceMemory: 4 }), 1024);
});

test('desktops keep full-size lightmaps', () => {
  assert.equal(lightmapLimit({ coarsePointer: false, deviceMemory: 8 }), Number.POSITIVE_INFINITY);
  assert.equal(lightmapLimit({ coarsePointer: false, deviceMemory: undefined }), Number.POSITIVE_INFINITY);
});

test('a lightmap drops its pixels from memory once the GPU has them, keeping its size', () => {
  const texture = new DataTexture(new Float32Array(2 * 2 * 4), 2, 2, RGBAFormat, FloatType);
  freeAfterUpload(texture);
  texture.onUpdate?.(texture);
  assert.equal(texture.image.data, null);
  assert.equal(texture.image.width, 2);
  assert.equal(texture.image.height, 2);
});

test('phones draw the window views at 2048 wide, desktops keep the full 4096', () => {
  assert.equal(viewWidthLimit({ coarsePointer: true, deviceMemory: undefined }), 2048);
  assert.equal(viewWidthLimit({ coarsePointer: false, deviceMemory: 2 }), 2048);
  assert.equal(viewWidthLimit({ coarsePointer: false, deviceMemory: 16 }), Number.POSITIVE_INFINITY);
});

test('a view that fits is used as it is, a wider one is scaled to the limit keeping its shape', () => {
  assert.deepEqual(fitWidth(4096, 2304, 2048), { width: 2048, height: 1152 });
  assert.deepEqual(fitWidth(1024, 576, 2048), { width: 1024, height: 576 });
});
