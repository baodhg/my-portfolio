import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatBytes, formatEta, formatPercent, formatRate, shortGpuName } from './format.ts';

test('sizes read in bytes, kilobytes or megabytes with one decimal for megabytes', () => {
  assert.equal(formatBytes(19313284), '19.3 MB');
  assert.equal(formatBytes(5146), '5 KB');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(null), '—');
});

test('a speed of zero is unknown rather than zero', () => {
  assert.equal(formatRate(0), '—');
  assert.equal(formatRate(12_400_000), '12.4 MB/s');
});

test('the time left reads in seconds, then minutes, and is unknown without a speed', () => {
  assert.equal(formatEta(Infinity), '—');
  assert.equal(formatEta(Number.NaN), '—');
  assert.equal(formatEta(0.4), '<1 s');
  assert.equal(formatEta(2.2), '~3 s');
  assert.equal(formatEta(65), '~1 min 5 s');
});

test('the percentage is a whole number that only reads 100 when done', () => {
  assert.equal(formatPercent(0), '0');
  assert.equal(formatPercent(0.999), '99');
  assert.equal(formatPercent(1), '100');
  assert.equal(formatPercent(1.2), '100');
});

test('the graphics card name drops the driver noise around it', () => {
  assert.equal(shortGpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'NVIDIA GeForce RTX 3060');
  assert.equal(shortGpuName('ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)'), 'Apple M3 Pro');
  assert.equal(shortGpuName('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Intel(R) UHD Graphics 620');
  assert.equal(shortGpuName('Apple GPU'), 'Apple GPU');
  assert.equal(shortGpuName(''), '');
});
