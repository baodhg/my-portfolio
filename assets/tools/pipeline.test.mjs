import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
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
