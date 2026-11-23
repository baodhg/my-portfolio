import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CORNER, H, NOTCH_H, NOTCH_W, W, safeProblems } from './display.ts';

test('the screen is a MacBook Pro 14 in points with a notch and rounded top corners', () => {
  assert.deepEqual([W, H], [1512, 982]);
  assert.equal(CORNER, 30);
  assert.deepEqual([NOTCH_W, NOTCH_H], [130, 32]);
});

test('accepts boxes inside the glass and rejects the corners, the notch and the edges', () => {
  assert.deepEqual(safeProblems({ x: 22, y: 10, w: 13, h: 16 }), []);
  assert.deepEqual(safeProblems({ x: 6, y: 6, w: 20, h: 14 }), ['in rounded corner']);
  assert.deepEqual(safeProblems({ x: W / 2 - 20, y: 8, w: 40, h: 14 }), ['under notch']);
  assert.deepEqual(safeProblems({ x: W - 10, y: 400, w: 20, h: 10 }), ['outside screen']);
  assert.deepEqual(safeProblems({ x: 196, y: 49, w: 1294, h: 918 }), []);
});
