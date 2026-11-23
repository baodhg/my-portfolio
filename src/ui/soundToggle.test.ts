import assert from 'node:assert/strict';
import { test } from 'node:test';

import { soundLabel } from './soundToggle.ts';

test('says what the radio button will do', () => {
  assert.equal(soundLabel(false).text, 'Radio');
  assert.match(soundLabel(false).aria, /^Play/);
  assert.equal(soundLabel(true).text, 'Radio on');
  assert.match(soundLabel(true).aria, /Turn the sound off/);
});
