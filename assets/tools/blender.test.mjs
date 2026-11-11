import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { test } from 'node:test';

import { findBlender } from './blender.mjs';

function withBlenderPath(value, run) {
  const previous = process.env.BLENDER_PATH;
  if (value === undefined) delete process.env.BLENDER_PATH;
  else process.env.BLENDER_PATH = value;
  try {
    run();
  } finally {
    if (previous === undefined) delete process.env.BLENDER_PATH;
    else process.env.BLENDER_PATH = previous;
  }
}

test('findBlender returns BLENDER_PATH when it is set', () => {
  withBlenderPath('D:/custom/blender.exe', () => {
    assert.equal(findBlender(), 'D:/custom/blender.exe');
  });
});

test('findBlender resolves an installed binary or a command name', () => {
  withBlenderPath(undefined, () => {
    const found = findBlender();
    if (isAbsolute(found)) assert.ok(existsSync(found), found);
    else assert.equal(found, 'blender');
  });
});
