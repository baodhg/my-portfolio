import assert from 'node:assert/strict';
import { test } from 'node:test';

import { blameOn, DownloadError, planDownloads, type DownloadSource } from './downloads.ts';

const manifest: DownloadSource = {
  model: 'scene.glb',
  modes: ['day', 'night'],
  atlases: [
    { name: 'furniture', maps: { day: 'furniture-day.exr', night: 'furniture-night.exr' } },
    { name: 'walls', maps: { day: 'walls-day.exr', night: 'walls-night.exr' } },
  ],
};

const sizes = {
  'scene/scene.glb': 19313284,
  'scene/furniture-day.exr': 6707175,
  'scene/furniture-night.exr': 6700372,
  'scene/walls-day.exr': 8706658,
  'library/mascot.glb': 61480,
};

const urlFor = (file: string) => `/scene/${file}?v=1`;

test('the scene model is listed first with its size and a short label', () => {
  const [model] = planDownloads(manifest, { folder: 'scene', sizes, urlFor });
  assert.deepEqual(model, {
    id: 'scene/scene.glb',
    label: 'scene',
    url: '/scene/scene.glb?v=1',
    bytes: 19313284,
    kind: 'model',
  });
});

test('every atlas gives one lightmap per mode, named by atlas and mode', () => {
  const lightmaps = planDownloads(manifest, { folder: 'scene', sizes, urlFor }).filter((item) => item.kind === 'lightmap');
  assert.deepEqual(
    lightmaps.map((item) => item.label),
    ['furniture · day', 'furniture · night', 'walls · day', 'walls · night'],
  );
  assert.equal(lightmaps[1]?.bytes, 6700372);
  assert.equal(lightmaps[1]?.url, '/scene/furniture-night.exr?v=1');
});

test('a file missing from the size table is listed with an unknown size', () => {
  const lightmaps = planDownloads(manifest, { folder: 'scene', sizes, urlFor });
  assert.equal(lightmaps.find((item) => item.label === 'walls · night')?.bytes, null);
});

test('the draft scene looks its sizes up under its own folder', () => {
  const [model] = planDownloads(manifest, {
    folder: 'scene-draft',
    sizes: { 'scene-draft/scene.glb': 1200 },
    urlFor: (file) => `/scene-draft/${file}`,
  });
  assert.equal(model?.id, 'scene-draft/scene.glb');
  assert.equal(model?.bytes, 1200);
});

test('a failed download names the file that failed and keeps the reason', async () => {
  const failure = blameOn('scene/walls-night.exr', Promise.reject(new Error('404 Not Found')));
  await assert.rejects(failure, (error: unknown) => {
    assert.ok(error instanceof DownloadError);
    assert.equal(error.id, 'scene/walls-night.exr');
    assert.equal(error.message, '404 Not Found');
    return true;
  });
});

test('a failure already blamed on a file keeps its first name', async () => {
  const inner = blameOn('scene/scene.glb', Promise.reject(new Error('broken')));
  await assert.rejects(blameOn('outer', inner), (error: unknown) => error instanceof DownloadError && error.id === 'scene/scene.glb');
});

test('extra models are appended after the bakes with their own sizes', () => {
  const list = planDownloads(manifest, {
    folder: 'scene',
    sizes,
    urlFor,
    extras: [{ path: 'library/mascot.glb', label: 'mascot', url: '/library/mascot.glb' }],
  });
  assert.deepEqual(list.at(-1), {
    id: 'library/mascot.glb',
    label: 'mascot',
    url: '/library/mascot.glb',
    bytes: 61480,
    kind: 'model',
  });
});
