import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { runBlender } from './blender.mjs';
import { exportLibrary } from './export-library.mjs';
import { galleryHtml, readCatalog } from './gallery.mjs';
import { renderPreview } from './preview.mjs';

const PIPELINE = join(dirname(fileURLToPath(import.meta.url)), '..', 'pipeline');

test('modelling kit builds closed, correctly sized parts with named materials', () => {
  assert.equal(runBlender(join(PIPELINE, 'test_kit.py')), 0);
});

test('studio scene has a bright day room, floor and walls, and a dark night', () => {
  assert.equal(runBlender(join(PIPELINE, 'test_scene.py')), 0);
});

test('every catalogue item builds at its declared real-world size with library materials', () => {
  assert.equal(runBlender(join(PIPELINE, 'test_catalog.py')), 0);
});

test('the GitHub wall hangs clear of the LED line and the certificate, inside the main view', () => {
  assert.equal(runBlender(join(PIPELINE, 'test_layout.py')), 0);
});

test('the MacBook glass has the real display aspect, square bottom corners and rounded top ones', () => {
  assert.equal(runBlender(join(PIPELINE, 'test_devices.py')), 0);
});

test('the review gallery shows every catalogue item with its size and five views', () => {
  const items = readCatalog();
  const html = galleryHtml(items);
  for (const item of items) {
    assert.ok(html.includes(`id="${item.id}"`), item.id);
    assert.ok(html.includes(`${item.builder}-beauty.png`), item.id);
    assert.ok(html.includes(`${item.size.map((metres) => Math.round(metres * 1000)).join(' × ')} mm`), item.id);
  }
  const glowing = items.filter((item) => item.glow);
  assert.ok(glowing.length > 0);
  for (const item of glowing) assert.ok(html.includes(`${item.builder}-night.png`), item.id);
  assert.equal(html.match(/<img /g).length, items.length * 5 + glowing.length);
});

const FLOAT = 5126;

function readGlb(path) {
  const data = readFileSync(path);
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  const length = data.readUInt32LE(12);
  const json = JSON.parse(data.toString('utf8', 20, 20 + length));
  return { json, binary: data.subarray(20 + length + 8) };
}

function readVec2(glb, accessorIndex) {
  const accessor = glb.json.accessors[accessorIndex];
  assert.equal(accessor.componentType, FLOAT);
  assert.equal(accessor.type, 'VEC2');
  const view = glb.json.bufferViews[accessor.bufferView];
  const stride = view.byteStride ?? 8;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const pairs = [];
  for (let i = 0; i < accessor.count; i += 1) {
    pairs.push([glb.binary.readFloatLE(start + i * stride), glb.binary.readFloatLE(start + i * stride + 4)]);
  }
  return pairs;
}

function primitivesOf(glb, nodeName) {
  const node = glb.json.nodes.find((candidate) => candidate.name === nodeName);
  return glb.json.meshes[node.mesh].primitives;
}

test('preview bake exports a scene with lightmap coordinates and a complete manifest', () => {
  const out = mkdtempSync(join(tmpdir(), 'bake-'));
  try {
    assert.equal(runBlender(join(PIPELINE, 'test_bake.py'), [out]), 0);
    const glb = readGlb(join(out, 'scene.glb'));
    const nodeNames = glb.json.nodes.map((node) => node.name);
    for (const name of ['backdrop', 'walls', 'wall_lines', 'desk', 'chair', 'pc_case', 'pc_case_rotor_0', 'curved_monitor', 'macbook', 'neon_sign', 'keyboard_graphite']) {
      assert.ok(nodeNames.includes(name), name);
    }
    assert.equal(glb.json.nodes.filter((node) => node.extras && typeof node.extras.key === 'string').length, 82);
    for (const mesh of glb.json.meshes) {
      for (const primitive of mesh.primitives) {
        assert.ok('TEXCOORD_1' in primitive.attributes, mesh.name);
      }
    }
    const [backdrop] = primitivesOf(glb, 'backdrop');
    const lightmapUv = readVec2(glb, backdrop.attributes.TEXCOORD_1);
    for (const axis of [0, 1]) {
      const values = lightmapUv.map((pair) => pair[axis]);
      const low = Math.min(...values);
      const high = Math.max(...values);
      assert.ok(low >= 0 && low < 0.05 && high > 0.95 && high <= 1, `backdrop lightmap axis ${axis} spans ${low}..${high}`);
    }
    const middle = (axis) => lightmapUv.map((pair) => pair[axis]).sort((a, b) => a - b)[Math.floor(lightmapUv.length / 2)];
    const [midU, midV] = [middle(0), middle(1)];
    const packed = lightmapUv.filter(([u, v]) => Math.hypot(u - midU, v - midV) < 0.1).length;
    assert.ok(packed > lightmapUv.length * 0.05, 'backdrop lightmap has vertices packed around the desk');
    assert.ok(glb.json.accessors[backdrop.attributes.POSITION].count < 8000, 'backdrop vertices are not split per face');
    const manifest = JSON.parse(readFileSync(join(out, 'scene.json'), 'utf8'));
    assert.deepEqual(manifest.modes, ['day', 'night']);
    for (const atlas of manifest.atlases) {
      for (const mode of manifest.modes) assert.ok(existsSync(join(out, atlas.maps[mode])), atlas.maps[mode]);
    }
    assert.deepEqual(manifest.atlases.map((atlas) => atlas.name), ['backdrop', 'walls', 'furniture', 'room', 'devices', 'keyboard']);
    const baked = manifest.atlases.flatMap((atlas) => atlas.objects);
    for (const name of nodeNames) assert.ok(baked.includes(name), name);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('library export keeps keys and fan rotors as separate named nodes', () => {
  const out = mkdtempSync(join(tmpdir(), 'library-'));
  try {
    assert.equal(exportLibrary(['keyboard_sky', 'pc_case'], out), 0);
    const keyboard = readGlb(join(out, 'keyboard_sky.glb')).json;
    const keys = keyboard.nodes.filter((node) => node.extras && typeof node.extras.key === 'string');
    assert.equal(keys.length, 82);
    for (const label of ['b', 'a', 'o', 'd', 'h', 'g', 'space', 'enter']) {
      assert.ok(keys.some((node) => node.extras.key === label), label);
    }
    const names = keyboard.materials.map((material) => material.name);
    for (const name of ['key_glow', 'legend_lit', 'legend_ink']) assert.ok(names.includes(name), name);
    const pc = readGlb(join(out, 'pc_case.glb')).json;
    assert.equal(pc.nodes.filter((node) => node.name.startsWith('pc_case_rotor_')).length, 5);
    const index = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'));
    assert.ok(index.find((item) => item.id === 'pc_case').glow);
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
