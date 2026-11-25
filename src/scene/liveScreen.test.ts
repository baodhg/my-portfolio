import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LinearFilter, LinearMipmapLinearFilter, Texture } from 'three';

import { SCREEN_ANISOTROPY, sharpen } from './liveScreen.ts';

test('a screen texture keeps mipmaps and the strongest anisotropic filter so it stays crisp at an angle', () => {
  const texture = sharpen(new Texture());
  assert.equal(texture.generateMipmaps, true);
  assert.equal(texture.minFilter, LinearMipmapLinearFilter);
  assert.equal(texture.magFilter, LinearFilter);
  assert.equal(texture.anisotropy, SCREEN_ANISOTROPY);
  assert.equal(SCREEN_ANISOTROPY, 16);
});
