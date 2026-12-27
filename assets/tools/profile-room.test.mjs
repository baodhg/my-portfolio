import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { captureUrl, isFresh, loopFrames, lowerQuality, profileFiles, seekTyping, uploadPictures, uploadUrl } from './profile-room.mjs';

test('each mode gets a moving picture and a still one', () => {
  assert.deepEqual(profileFiles('night'), { animated: 'room-night.webp', still: 'room-night-still.webp' });
  assert.deepEqual(profileFiles('day'), { animated: 'room-day.webp', still: 'room-day-still.webp' });
});

test('the capture page asks for a shot in the chosen mode, with an optional framing', () => {
  assert.equal(captureUrl('https://baodhg.id.vn/', 'night'), 'https://baodhg.id.vn/?shot&mode=night');
  assert.equal(captureUrl('http://localhost:5191', 'day', '1,2,3,4,5,6,30'), 'http://localhost:5191/?shot&mode=day&view=1,2,3,4,5,6,30');
});

test('the loop renders a little extra and fades the tail into the head so it repeats without a jump', () => {
  const frames = loopFrames(6, 2);
  assert.equal(frames.length, 6);
  assert.deepEqual(frames[0], { from: 2, into: null, weight: 0 });
  assert.deepEqual(frames[3], { from: 5, into: null, weight: 0 });
  assert.deepEqual(frames[4], { from: 6, into: 0, weight: 1 / 2 });
  assert.deepEqual(frames[5], { from: 7, into: 1, weight: 1 });
});

test('the last output frame equals the frame just before the first, so the seam is one ordinary step', () => {
  const frames = loopFrames(120, 12);
  const last = frames.at(-1);
  assert.equal(last.weight, 1);
  assert.equal(last.into + 1, frames[0].from);
});

test('numbers synced within a day and a half are fresh enough to publish', () => {
  const now = new Date('2026-11-25T03:00:00Z');
  assert.equal(isFresh('2026-11-25T02:40:00Z', now), true);
  assert.equal(isFresh('2026-11-23T14:00:00Z', now), false);
  assert.equal(isFresh('not a date', now), false);
  assert.equal(isFresh(undefined, now), false);
});

test('the loop starts on the frame the mascot first lands on a key, not while it walks over, found without drawing', async () => {
  const states = [{ typing: false, pressing: null }, { typing: true, pressing: null }, { typing: true, pressing: null }, { typing: true, pressing: 'g' }, { typing: true, pressing: null }];
  let calls = 0;
  const started = await seekTyping(async () => states[calls++] ?? { typing: false, pressing: null }, 1000, 50);
  assert.equal(started, 200);
  assert.equal(calls, 4);
});

test('the loop gives up looking for typing after the time limit', async () => {
  let calls = 0;
  const started = await seekTyping(async () => {
    calls++;
    return { typing: true, pressing: null };
  }, 500, 50);
  assert.equal(started, null);
  assert.equal(calls, 10);
});

test('a picture too heavy for the GitHub image proxy is encoded again a little softer, down to a floor', () => {
  assert.equal(lowerQuality(88), 84);
  assert.equal(lowerQuality(54), 50);
  assert.equal(lowerQuality(50), null);
});

test('each picture is uploaded under its own name', () => {
  assert.equal(uploadUrl('https://api.baodhg.id.vn/', 'room-night.webp'), 'https://api.baodhg.id.vn/v1/analytics/room/room-night.webp');
});

test('uploading stops at the first refused picture and never runs without the token', async () => {
  const sent = [];
  const fetcher = async (url, init) => {
    sent.push([url, init.headers.authorization]);
    return sent.length === 1 ? new Response(null, { status: 204 }) : new Response('nope', { status: 401 });
  };
  const folder = fileURLToPath(new URL('.', import.meta.url));
  await assert.rejects(uploadPictures('https://api.example', folder, ['profile-room.mjs', 'poster.mjs', 'blender.mjs'], 'secret', fetcher), { message: 'Uploading poster.mjs failed: 401' });
  assert.deepEqual(sent.map(([url]) => url), ['https://api.example/v1/analytics/room/profile-room.mjs', 'https://api.example/v1/analytics/room/poster.mjs']);
  assert.equal(sent[0][1], 'Bearer secret');
  await assert.rejects(uploadPictures('https://api.example', folder, ['poster.mjs'], undefined, fetcher), /STATS_INGEST_TOKEN/);
});

test('lỗi trước khi nhận phản hồi không ghi header xác thực của ảnh', async () => {
  const folder = fileURLToPath(new URL('.', import.meta.url));
  const fail = (_url, init) => {
    throw new TypeError(`Invalid header: ${init.headers.authorization}`);
  };
  await assert.rejects(uploadPictures('https://api.example', folder, ['poster.mjs'], 'sample-ingest', fail), { message: 'Uploading poster.mjs failed before receiving a response' });
});
