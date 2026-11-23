import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SOUND_LABEL, soundText } from './soundToggle.ts';

test('keeps a fixed accessible name and shows the state in the visible text', () => {
  assert.equal(SOUND_LABEL, 'Radio');
  assert.equal(soundText(false), 'Radio');
  assert.equal(soundText(true), 'Radio on');
  assert.ok(soundText(true).startsWith(SOUND_LABEL));
});
