import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { runBlender } from './blender.mjs';
import { renderPreview } from './preview.mjs';

const PIPELINE = join(dirname(fileURLToPath(import.meta.url)), '..', 'pipeline');

test('modelling kit builds closed, correctly sized parts with named materials', () => {
  assert.equal(runBlender(join(PIPELINE, 'test_kit.py')), 0);
});

test('studio scene has a real-size desk, a bright day backdrop and a dark night', () => {
  assert.equal(runBlender(join(PIPELINE, 'test_scene.py')), 0);
});

function readGlbJson(path) {
  const data = readFileSync(path);
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  const length = data.readUInt32LE(12);
  return JSON.parse(data.toString('utf8', 20, 20 + length));
}

test('preview bake exports a scene with lightmap coordinates and a complete manifest', () => {
  const out = mkdtempSync(join(tmpdir(), 'bake-'));
  try {
    assert.equal(runBlender(join(PIPELINE, 'test_bake.py'), [out]), 0);
    const gltf = readGlbJson(join(out, 'scene.glb'));
    assert.deepEqual(gltf.nodes.map((node) => node.name).sort(), ['backdrop', 'desk']);
    for (const mesh of gltf.meshes) {
      for (const primitive of mesh.primitives) {
        assert.ok('TEXCOORD_1' in primitive.attributes, mesh.name);
      }
    }
    const manifest = JSON.parse(readFileSync(join(out, 'scene.json'), 'utf8'));
    assert.deepEqual(manifest.modes, ['day', 'night']);
    for (const atlas of manifest.atlases) {
      for (const mode of manifest.modes) assert.ok(existsSync(join(out, atlas.maps[mode])), atlas.maps[mode]);
    }
    assert.ok(manifest.atlases.flatMap((atlas) => atlas.objects).includes('desk'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('preview renders four shape views and one material view of a part', () => {
  const out = mkdtempSync(join(tmpdir(), 'preview-'));
  try {
    const status = renderPreview('kit', 'sample_part', out, { PREVIEW_SAMPLES: '4', PREVIEW_SCALE: '25' });
    assert.equal(status, 0);
    const names = readdirSync(out).sort();
    assert.deepEqual(names, [
      'sample_part-back.png',
      'sample_part-beauty.png',
      'sample_part-front.png',
      'sample_part-iso.png',
      'sample_part-side.png',
    ]);
    assert.ok(existsSync(join(out, 'sample_part-beauty.png')));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
