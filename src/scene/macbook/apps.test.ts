import assert from 'node:assert/strict';
import { test } from 'node:test';

import { eventLine, inCountry } from './apps.ts';

test('writes anonymous signals in plain English with the right article', () => {
  assert.equal(inCountry('US'), 'the United States');
  assert.equal(inCountry('VN'), 'Vietnam');
  assert.equal(eventLine({ name: 'project_open', country: 'US', minutesAgo: 4, project: 'qizhub' }), 'Someone in the United States opened QizHub');
  assert.equal(eventLine({ name: 'enter_room', country: null, minutesAgo: 0, project: null }), 'Someone entered the room');
  assert.equal(eventLine({ name: 'project_open', country: 'VN', minutesAgo: 0, project: null }), 'Someone in Vietnam opened a project');
});
