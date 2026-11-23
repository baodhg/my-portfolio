import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clipToWidth, lockClock, lockDate, minuteKey, notificationCards, relativeStamp } from './phoneScreen.ts';

const NOW = new Date('2026-11-23T12:18:00Z');
const VN = { locale: 'vi-VN', timeZone: 'Asia/Ho_Chi_Minh' };
const US = { locale: 'en-US', timeZone: 'Asia/Ho_Chi_Minh' };

test('the lock screen speaks the viewer language and drops AM/PM from the big clock', () => {
  assert.equal(lockClock(NOW, VN), '19:18');
  assert.equal(lockDate(NOW, VN), 'Thứ Hai, 23 tháng 11');
  assert.equal(lockClock(NOW, US), '7:18');
  assert.equal(lockDate(NOW, US), 'Monday, November 23');
});

test('notification stamps are relative to the viewer clock', () => {
  assert.equal(relativeStamp('2026-11-21T12:18:00Z', NOW, VN), 'Hôm kia');
  assert.equal(relativeStamp('2026-11-21T12:18:00Z', NOW, US), '2 days ago');
  assert.equal(relativeStamp('2026-11-23T11:18:00Z', NOW, US), '1 hour ago');
  assert.equal(relativeStamp('2026-11-23T12:17:50Z', NOW, US), 'now');
  assert.equal(relativeStamp('2026-10-01T00:00:00Z', NOW, US), 'Oct 1');
});

test('the screen redraws when the minute changes, not every frame', () => {
  assert.equal(minuteKey(new Date('2026-11-23T12:18:05Z')), minuteKey(new Date('2026-11-23T12:18:59Z')));
  assert.notEqual(minuteKey(new Date('2026-11-23T12:18:59Z')), minuteKey(new Date('2026-11-23T12:19:00Z')));
});

test('turns GitHub notifications into the three newest cards', () => {
  const cards = notificationCards(
    [
      { kind: 'follower', at: '2026-11-23T05:00:00Z', total: 6, gained: 1 },
      { kind: 'merged', at: '2026-11-21T13:41:31Z', repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', number: 333, title: 'carry past medical history into new records' },
      { kind: 'star', at: '2026-11-06T10:00:00Z', repo: 'FLOW' },
      { kind: 'star', at: '2026-10-06T10:00:00Z', repo: 'old' },
    ],
    { login: 'baodhg', stars: 9, contributions: 27798, createdAt: '2023-06-13T07:15:58Z', syncedAt: '2026-11-23T05:00:00Z' },
  );
  assert.deepEqual(cards, [
    { title: 'baodhg', body: 'New follower · 6 followers', at: '2026-11-23T05:00:00Z' },
    { title: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', body: 'Pull request #333 merged · carry past medical history into new records', at: '2026-11-21T13:41:31Z' },
    { title: 'baodhg/FLOW', body: 'Your repository got a new star · 9 stars', at: '2026-11-06T10:00:00Z' },
  ]);
});

test('fills a quiet feed with the contribution milestone', () => {
  const cards = notificationCards([], { login: 'baodhg', stars: 9, contributions: 27798, createdAt: '2023-06-13T07:15:58Z', syncedAt: '2026-11-23T05:00:00Z' });
  assert.deepEqual(cards, [{ title: 'baodhg', body: '27,798 contributions since Jun 2023', at: '2026-11-23T05:00:00Z' }]);
});

test('keeps the newest card on top, as iOS does, once the milestone joins the feed', () => {
  const cards = notificationCards([{ kind: 'star', at: '2026-11-06T10:00:00Z', repo: 'FLOW' }], { login: 'baodhg', stars: 9, contributions: 27798, createdAt: '2023-06-13T07:15:58Z', syncedAt: '2026-11-23T05:00:00Z' });
  assert.deepEqual(cards.map((card) => card.at), ['2026-11-23T05:00:00Z', '2026-11-06T10:00:00Z']);
});

test('clips a long title with an ellipsis so it never reaches the time column', () => {
  const measure = (value: string) => value.length * 10;
  assert.equal(clipToWidth('Qu-n-ly-Phong-Kham-LongT/Web_BE', 120, measure), 'Qu-n-ly-Pho…');
  assert.ok(measure(clipToWidth('Qu-n-ly-Phong-Kham-LongT/Web_BE', 120, measure)) <= 120);
  assert.equal(clipToWidth('baodhg', 120, measure), 'baodhg');
});
