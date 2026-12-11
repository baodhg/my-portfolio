import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createFlowMotion, MOTION_SECONDS, tweenCard } from './motion.ts';
import type { FlowCard } from './summary.ts';

const CARD: FlowCard = {
  records: [
    { icon: 'download', label: 'Downloads', value: '2,934', note: 'all time', highlight: true },
    { icon: 'tag', label: 'Latest', value: 'v1.6.0', note: '27 releases', highlight: false },
  ],
  days: [
    { day: '2026-12-09', downloads: 40, release: false },
    { day: '2026-12-10', downloads: 120, release: true },
  ],
  peak: { index: 1, downloads: 120 },
  axis: [],
  agents: [{ id: 'codex', share: 70 }, { id: 'claude', share: 30 }],
  skills: [
    { name: 'flow', total: 100, parts: [{ agent: 'codex', count: 80 }, { agent: 'claude', count: 20 }] },
    { name: 'flow-plan', total: 40, parts: [{ agent: 'codex', count: 40 }] },
  ],
  sessions: 140,
  skillCount: 2,
  live: true,
  syncedAt: '17:30',
};

test('a card that has finished moving is drawn exactly as fetched', () => {
  assert.deepEqual(tweenCard(null, CARD, 1), CARD);
});

test('from nothing, numbers start at zero and words are shown as they are', () => {
  const start = tweenCard(null, CARD, 0);
  assert.equal(start.records[0]?.value, '0');
  assert.equal(start.records[1]?.value, 'v1.6.0');
  assert.equal(start.days[1]?.downloads, 0);
  assert.equal(start.peak?.shown, 0);
  assert.equal(start.skills[0]?.total, 0);
  assert.equal(start.sessions, 0);
});

test('bars grow against the final scale, so the tallest one ends at full height', () => {
  const start = tweenCard(null, CARD, 0);
  assert.equal(start.peak?.downloads, 120);
  assert.equal(start.most, 100);
});

test('counting never runs backwards on the way up', () => {
  let previous = -1;
  for (let step = 0; step <= 50; step++) {
    const value = Number(tweenCard(null, CARD, step / 50).records[0]!.value.replaceAll(',', ''));
    assert.ok(value >= previous);
    previous = value;
  }
  assert.equal(previous, 2934);
});

test('a refresh moves from the old numbers, not from zero', () => {
  const older: FlowCard = { ...CARD, records: [{ ...CARD.records[0]!, value: '2,900' }, CARD.records[1]!], sessions: 130 };
  const start = tweenCard(older, CARD, 0);
  assert.equal(start.records[0]?.value, '2,900');
  assert.equal(start.sessions, 130);
  assert.equal(start.days[0]?.downloads, 40);
});

test('the motion plays once per replay and can be finished at once', () => {
  const motion = createFlowMotion();
  motion.show(CARD);
  assert.equal(motion.frame()?.sessions, 0);
  assert.ok(motion.step(MOTION_SECONDS));
  assert.ok(motion.settled());
  assert.deepEqual(motion.frame(), CARD);
  assert.equal(motion.step(0.1), false);
  motion.replay();
  assert.equal(motion.frame()?.sessions, 0);
  motion.step(Number.POSITIVE_INFINITY);
  assert.deepEqual(motion.frame(), CARD);
});
