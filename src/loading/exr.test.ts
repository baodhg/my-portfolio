import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DataTexture, FloatType, RGBAFormat } from 'three';
import { EXRExporter } from 'three/addons/exporters/EXRExporter.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

import { decodeExr, textureFromDecoded } from './exrDecode.ts';

class NodeProgressEvent extends Event {
  lengthComputable: boolean;
  loaded: number;
  total: number;

  constructor(type: string, init: { lengthComputable?: boolean; loaded?: number; total?: number } = {}) {
    super(type);
    this.lengthComputable = init.lengthComputable ?? false;
    this.loaded = init.loaded ?? 0;
    this.total = init.total ?? 0;
  }
}
globalThis.ProgressEvent ??= NodeProgressEvent as unknown as typeof ProgressEvent;

async function sampleExr(): Promise<ArrayBuffer> {
  const pixels = new Float32Array(8 * 4 * 4).map((_, index) => (index % 7) * 0.37 + index * 0.01);
  const source = new DataTexture(pixels, 8, 4, RGBAFormat, FloatType);
  const bytes = await new EXRExporter().parse(source);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

test('a bake decoded off the main thread gives the same texture the loader gives', async () => {
  const buffer = await sampleExr();
  const url = `data:application/octet-stream;base64,${Buffer.from(buffer).toString('base64')}`;
  const reference = await new EXRLoader().loadAsync(url);
  const decoded = textureFromDecoded(decodeExr(buffer.slice(0)));

  assert.equal(decoded.image.width, reference.image.width);
  assert.equal(decoded.image.height, reference.image.height);
  assert.deepEqual(decoded.image.data, reference.image.data);
  for (const field of ['format', 'type', 'colorSpace', 'flipY', 'minFilter', 'magFilter', 'wrapS', 'wrapT', 'generateMipmaps', 'anisotropy'] as const) {
    assert.equal(decoded[field], reference[field], field);
  }
});

test('the decoded pixels keep their own buffer so they can move between threads', async () => {
  const decoded = decodeExr(await sampleExr());
  assert.equal(decoded.data.byteOffset, 0);
  assert.equal(decoded.data.buffer.byteLength, decoded.data.byteLength);
});

test('a file that is not an EXR is refused with a clear reason', () => {
  assert.throws(() => decodeExr(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer), /EXR/);
});

test('a decoder closed after a failed load refuses late downloads instead of starting new workers', async () => {
  const { createExrPool } = await import('./exr.ts');
  const buffer = await sampleExr();
  const url = `data:application/octet-stream;base64,${Buffer.from(buffer).toString('base64')}`;
  const pool = createExrPool(2);
  pool.dispose();
  await assert.rejects(pool.load(url), /closed/);
});
