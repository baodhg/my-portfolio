import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { collectSizes } from './assetSizes.ts';

const root = mkdtempSync(join(tmpdir(), 'asset-sizes-'));
after(() => rmSync(root, { recursive: true, force: true }));

function place(path: string, bytes: number): void {
  const full = join(root, path);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, Buffer.alloc(bytes));
}

place('scene/scene.glb', 1500);
place('scene/walls-day.exr', 700);
place('scene-draft/scene.glb', 90);
place('library/mascot.glb', 60);
place('library/projector.glb', 30);
place('library/chair.glb', 10);
place('view/day.jpg', 5);

test('the scene folders and the two library models the scene loads are measured', () => {
  assert.deepEqual(collectSizes(root, { shippedOnly: false }), {
    'library/mascot.glb': 60,
    'library/projector.glb': 30,
    'scene-draft/scene.glb': 90,
    'scene/scene.glb': 1500,
    'scene/walls-day.exr': 700,
  });
});

test('a production build leaves out the draft scene that never ships', () => {
  const sizes = collectSizes(root, { shippedOnly: true });
  assert.equal(sizes['scene-draft/scene.glb'], undefined);
  assert.equal(sizes['scene/scene.glb'], 1500);
});

test('a missing public folder gives an empty table instead of failing the build', () => {
  assert.deepEqual(collectSizes(join(root, 'nowhere'), { shippedOnly: false }), {});
});
