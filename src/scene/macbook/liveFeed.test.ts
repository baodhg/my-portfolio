import assert from 'node:assert/strict';
import { test } from 'node:test';

import { liveUrl, loadLiveFeed, parseLiveFeed } from './liveFeed.ts';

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
