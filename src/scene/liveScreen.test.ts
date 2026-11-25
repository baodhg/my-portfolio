import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LinearFilter, LinearMipmapLinearFilter, Texture } from 'three';

import { SCREEN_ANISOTROPY, canvasSize, sharpen } from './liveScreen.ts';

test('a screen texture keeps mipmaps and the strongest anisotropic filter so it stays crisp at an angle', () => {
  const texture = sharpen(new Texture());
  assert.equal(texture.generateMipmaps, true);
  assert.equal(texture.minFilter, LinearMipmapLinearFilter);
  assert.equal(texture.magFilter, LinearFilter);
  assert.equal(texture.anisotropy, SCREEN_ANISOTROPY);
  assert.equal(SCREEN_ANISOTROPY, 16);
});

test('a screen drawn at twice its layout size gets a canvas twice as wide and tall, in whole pixels', () => {
  assert.deepEqual(canvasSize(1720, 818, 2), { width: 3440, height: 1636 });
  assert.deepEqual(canvasSize(720, 1216, 1.5), { width: 1080, height: 1824 });
  assert.deepEqual(canvasSize(1512, 982, 0.75), { width: 1134, height: 737 });
});
