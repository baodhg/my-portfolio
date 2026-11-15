import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Download } from './downloads.ts';
import { approach, createProgress, PHASE_WEIGHTS } from './progress.ts';

const MB = 1_000_000;

function download(id: string, bytes: number | null, kind: Download['kind'] = 'lightmap'): Download {
  return { id, label: id, url: `/${id}`, bytes, kind };
}

test('the phase weights add up to the whole bar', () => {
  const total = Object.values(PHASE_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
});

test('downloading half of every byte fills half of the download share', () => {
  const progress = createProgress([download('a', 40 * MB), download('b', 60 * MB)]);
  progress.received('a', 20 * MB, null, 0);
  progress.received('b', 30 * MB, null, 0);
  assert.ok(Math.abs(progress.target() - PHASE_WEIGHTS.fetch / 2) < 1e-9);
});

test('the later phases fill their own share once the bytes are in', () => {
  const progress = createProgress([download('a', 10 * MB)]);
  progress.finished('a', 0);
  progress.step('decode', 1, 1);
  progress.step('upload', 1, 1);
  progress.step('compile', 5, 10);
  const expected = PHASE_WEIGHTS.fetch + PHASE_WEIGHTS.decode + PHASE_WEIGHTS.upload + PHASE_WEIGHTS.compile / 2;
  assert.ok(Math.abs(progress.target() - expected) < 1e-9);
});

test('a file of unknown size counts with the size the server reports', () => {
  const progress = createProgress([download('a', null), download('b', 10 * MB)]);
  progress.received('a', 5 * MB, 10 * MB, 0);
  assert.equal(progress.totalBytes(), 20 * MB);
  assert.equal(progress.loadedBytes(), 5 * MB);
});

test('the shown progress never goes back, even when a total grows', () => {
  const progress = createProgress([download('a', null)]);
  progress.received('a', 9 * MB, 10 * MB, 0);
  let shown = 0;
  for (let i = 0; i < 200; i++) shown = approach(shown, progress.target(), 1 / 60);
  const before = shown;
  progress.received('a', 9 * MB, 40 * MB, 0);
  assert.ok(progress.target() < before);
  for (let i = 0; i < 60; i++) {
    const next = approach(shown, progress.target(), 1 / 60);
    assert.ok(next >= shown);
    shown = next;
  }
});

test('the shown progress reaches its target and never passes it', () => {
  let shown = 0;
  for (let i = 0; i < 600; i++) {
    shown = approach(shown, 0.5, 1 / 60);
    assert.ok(shown <= 0.5);
  }
  assert.equal(shown, 0.5);
});

test('ten megabytes in one second reads as about ten megabytes a second', () => {
  const progress = createProgress([download('a', 100 * MB)]);
  for (let ms = 0; ms <= 1000; ms += 100) progress.received('a', (ms / 1000) * 10 * MB, null, ms);
  assert.ok(Math.abs(progress.rate(1000) - 10 * MB) < 0.5 * MB);
});

test('twenty megabytes left at ten a second is about two seconds', () => {
  const progress = createProgress([download('a', 30 * MB)]);
  for (let ms = 0; ms <= 1000; ms += 100) progress.received('a', (ms / 1000) * 10 * MB, null, ms);
  assert.ok(Math.abs(progress.eta(1000) - 2) < 0.2);
});

test('before any byte arrives the speed and the time left are unknown', () => {
  const progress = createProgress([download('a', 30 * MB)]);
  assert.equal(progress.rate(0), 0);
  assert.equal(progress.eta(0), Infinity);
});

test('twenty seconds without a new byte is a stall, and a byte ends it', () => {
  const progress = createProgress([download('a', 30 * MB)]);
  progress.received('a', 1 * MB, null, 0);
  assert.equal(progress.stalled(19_000), false);
  assert.equal(progress.stalled(20_001), true);
  progress.received('a', 2 * MB, null, 20_500);
  assert.equal(progress.stalled(21_000), false);
});

test('a file goes from queued to loading to processing to done', () => {
  const progress = createProgress([download('a', 10 * MB)]);
  assert.equal(progress.fileState('a'), 'queued');
  progress.received('a', 1 * MB, null, 0);
  assert.equal(progress.fileState('a'), 'loading');
  progress.finished('a', 10);
  assert.equal(progress.fileState('a'), 'processing');
  progress.processed('a');
  assert.equal(progress.fileState('a'), 'done');
  assert.equal(progress.fileBytes('a').loaded, 10 * MB);
});

test('an unknown file has no state instead of failing', () => {
  assert.equal(createProgress([]).fileState('missing'), null);
});

test('a later phase remembers how many of its steps are done', () => {
  const progress = createProgress([download('a', 1 * MB)]);
  assert.deepEqual(progress.stepOf('compile'), { done: 0, count: 0 });
  progress.step('compile', 3, 12);
  assert.deepEqual(progress.stepOf('compile'), { done: 3, count: 12 });
});

test('once every file is in, waiting on later phases is not a stall', () => {
  const progress = createProgress([download('a', 1 * MB)]);
  progress.finished('a', 0);
  assert.equal(progress.stalled(60_000), false);
});
