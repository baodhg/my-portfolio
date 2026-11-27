import assert from 'node:assert/strict';
import { test } from 'node:test';

import { liveUrl, loadLiveFeed, parseLiveFeed, untilLoaded } from './liveFeed.ts';

test('asks about the viewer only when we know their visitor id', () => {
  assert.equal(liveUrl('https://api.baodhg.id.vn/', null), 'https://api.baodhg.id.vn/v1/analytics/live');
  assert.equal(liveUrl('https://api.baodhg.id.vn', 'abc'), 'https://api.baodhg.id.vn/v1/analytics/live?visitor=abc');
  assert.equal(liveUrl(null, 'abc'), null);
});

test('keeps only well-formed rows from the feed', () => {
  const feed = parseLiveFeed({ countries: [{ country: 'VN', views: 18 }, { country: 1 }], events: [{ name: 'enter_room', country: 'US', minutesAgo: 3, project: null }], visitors: 10, you: { number: 11, country: 'VN' } });
  assert.deepEqual(feed, { countries: [{ country: 'VN', views: 18 }], events: [{ name: 'enter_room', country: 'US', minutesAgo: 3, project: null }], visitors: 10, you: { number: 11, country: 'VN' } });
  assert.equal(parseLiveFeed({ countries: 'x' }), null);
});

test('returns null when the API is down', async () => {
  assert.equal(await loadLiveFeed('https://api', (async () => new Response('', { status: 500 })) as typeof fetch), null);
});

test('a picture keeps asking for the live feed until it arrives, then reuses it', async () => {
  const feed = { visitors: 3 } as unknown as NonNullable<Awaited<ReturnType<typeof loadLiveFeed>>>;
  let calls = 0;
  const load = untilLoaded(async () => (++calls < 3 ? null : feed), 5, 0);
  assert.equal(await load(), feed);
  assert.equal(await load(), feed);
  assert.equal(calls, 3);
});

test('a picture gives up on the live feed after a few tries', async () => {
  let calls = 0;
  const load = untilLoaded(async () => {
    calls++;
    return null;
  }, 4, 0);
  assert.equal(await load(), null);
  assert.equal(calls, 4);
});
