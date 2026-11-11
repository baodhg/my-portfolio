import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ShaderLib } from 'three';

import { patchFragmentShader } from './lightmapMaterial.ts';

test('the physical material shader blends day and night lightmaps by nightMix', () => {
  const patched = patchFragmentShader(ShaderLib.physical.fragmentShader);
  assert.ok(patched.includes('mix( texture2D( lightMap, vLightMapUv ), texture2D( nightLightMap, vLightMapUv ), nightMix )'));
  assert.ok(patched.includes('uniform sampler2D nightLightMap;'));
  assert.ok(patched.indexOf('uniform float nightMix;') < patched.indexOf('void main() {'));
});

test('the patched shader takes no diffuse light from the environment map', () => {
  const patched = patchFragmentShader(ShaderLib.physical.fragmentShader);
  assert.ok(!patched.includes('getIBLIrradiance( geometryNormal )'));
  assert.ok(!patched.includes('#include <lights_fragment_maps>'));
});

test('patching fails loudly when three.js changes the shader text', () => {
  assert.throws(() => patchFragmentShader('void main() {}'), /update lightmapMaterial/);
  assert.throws(() => patchFragmentShader(ShaderLib.physical.fragmentShader, 'changed chunk'), /update lightmapMaterial/);
});
