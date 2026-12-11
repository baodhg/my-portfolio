import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventLine } from './macbook/apps.ts';
import { PROJECTS } from './projectUi.ts';
import { STORIES } from './showcase.ts';

test('FLOW is the first of four projects and has its own story', () => {
  assert.deepEqual(PROJECTS.map((project) => project.id), ['flow', 'qizhub', 'crm', 'netverse']);
  const flow = STORIES[0];
  assert.equal(flow?.title, 'FLOW');
  assert.ok(flow?.tagline);
  assert.ok(flow?.stack.length);
});

test('the live feed names FLOW when someone opens it', () => {
  assert.equal(eventLine({ name: 'project_open', country: 'US', minutesAgo: 1, project: 'flow' }), 'Someone in the United States opened FLOW');
});
