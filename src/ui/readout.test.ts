import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clockText, compact } from './readout.ts';

test('small counts are shown whole', () => {
  assert.equal(compact(0), '0');
  assert.equal(compact(87), '87');
  assert.equal(compact(999), '999');
});

test('thousands keep one decimal only below ten thousand', () => {
  assert.equal(compact(1234), '1.2k');
  assert.equal(compact(48_600), '49k');
  assert.equal(compact(412_300), '412k');
});

test('millions keep two decimals below ten million', () => {
  assert.equal(compact(1_256_000), '1.26M');
  assert.equal(compact(12_400_000), '12.4M');
});

test('the clock pads hours and minutes', () => {
  assert.equal(clockText(new Date(2026, 10, 15, 9, 5)), '09:05');
  assert.equal(clockText(new Date(2026, 10, 15, 23, 48)), '23:48');
});
