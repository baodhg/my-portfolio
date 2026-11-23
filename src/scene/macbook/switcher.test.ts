import assert from 'node:assert/strict';
import { test } from 'node:test';

import { APPS, createSwitcher, hitApp, slotRect } from './switcher.ts';

test('cycles through the three apps on its own every 13 seconds', () => {
  const switcher = createSwitcher({ hold: 13, duration: 0.85, auto: true });
  assert.equal(switcher.active, 'blender');
  switcher.tick(12.9);
  assert.equal(switcher.active, 'blender');
  switcher.tick(13.1);
  assert.equal(switcher.active, 'audience');
  assert.equal(switcher.previous, 'blender');
  assert.ok(switcher.progress(13.1) < 0.2);
  switcher.tick(26.2);
  assert.equal(switcher.active, 'radio');
  switcher.tick(39.3);
  assert.equal(switcher.active, 'blender');
});

test('stays on one app when the visitor prefers reduced motion', () => {
  const switcher = createSwitcher({ hold: 13, duration: 0.85, auto: false });
  switcher.tick(100);
  assert.equal(switcher.active, 'blender');
});

test('a click picks an app, waits out a running transition, and restarts the timer', () => {
  const switcher = createSwitcher({ hold: 13, duration: 0.85, auto: true });
  assert.equal(switcher.choose('radio', 2), true);
  assert.equal(switcher.active, 'radio');
  assert.equal(switcher.choose('audience', 2.3), false);
  assert.equal(switcher.choose('radio', 5), false);
  switcher.tick(14.9);
  assert.equal(switcher.active, 'radio');
  switcher.tick(15.1);
  assert.equal(switcher.active, 'blender');
});

test('maps a click on the screen to a Stage Manager thumbnail', () => {
  const others = APPS.filter((app) => app !== 'blender');
  const first = slotRect(0);
  assert.equal(hitApp(others, first.x + 10, first.y + 10), others[0]);
  assert.equal(hitApp(others, slotRect(1).x + 5, slotRect(1).y + slotRect(1).h + 20), others[1]);
  assert.equal(hitApp(others, 800, 500), null);
});
