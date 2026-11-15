import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { shipsToProduction } from './publicFiles.ts';

test('the main scene, its bakes and the window views ship', () => {
  assert.equal(shipsToProduction('scene/scene.glb'), true);
  assert.equal(shipsToProduction('scene/scene.json'), true);
  assert.equal(shipsToProduction('scene/furniture-night.exr'), true);
  assert.equal(shipsToProduction('view/day-mid.webp'), true);
  assert.equal(shipsToProduction('assets/main-abc123.js'), true);
});

test('the draft scene never ships', () => {
  assert.equal(shipsToProduction('scene-draft/scene.glb'), false);
  assert.equal(shipsToProduction('scene-draft/scene.json'), false);
});

test('only the library models the main scene loads ship', () => {
  assert.equal(shipsToProduction('library/mascot.glb'), true);
  assert.equal(shipsToProduction('library/projector.glb'), true);
  assert.equal(shipsToProduction('library/chair.glb'), false);
  assert.equal(shipsToProduction('library/index.json'), false);
});

test('windows separators are treated like forward slashes', () => {
  assert.equal(shipsToProduction('scene-draft\\scene.glb'), false);
  assert.equal(shipsToProduction('library\\mascot.glb'), true);
});

test('every library model the scene code loads ships', () => {
  const sceneDir = new URL('../scene/', import.meta.url);
  const referenced = readdirSync(sceneDir)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .flatMap((file) => [...readFileSync(new URL(file, sceneDir), 'utf8').matchAll(/library\/([\w-]+\.glb)/g)])
    .map((match) => `library/${match[1]}`);
  assert.ok(referenced.length >= 2);
  for (const path of referenced) assert.equal(shipsToProduction(path), true, path);
});
