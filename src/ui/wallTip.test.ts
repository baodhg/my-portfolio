import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tipText } from './wallTip.ts';

test('names the day and how many contributions it had', () => {
  assert.equal(tipText({ date: '2026-09-25', count: 515 }, 'en-US'), '515 contributions · Fri, Sep 25, 2026');
  assert.equal(tipText({ date: '2026-09-26', count: 1 }, 'en-US'), '1 contribution · Sat, Sep 26, 2026');
  assert.equal(tipText({ date: '2026-09-27', count: 0 }, 'en-US'), '0 contributions · Sun, Sep 27, 2026');
});
