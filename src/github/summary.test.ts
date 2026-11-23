import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadGithubSummary, parseGithubSummary, summaryUrl } from './summary.ts';

const VALID = {
  login: 'baodhg',
  createdAt: '2023-06-13T07:15:58Z',
  syncedAt: '2026-11-23T05:00:00.000Z',
  today: '2026-11-23',
  totals: { contributions: 27798, activeDays: 437, days: 1260, commits: 17484, nonMergeCommits: 9440, pullRequests: 4533, merged: 4429, issues: 1395, reviews: 15, stars: 9, followers: 5, repositories: 8, repositoriesTouched: 69 },
  rank: { level: 'A-', percentile: 33.85 },
  trophies: [{ name: 'Commits', value: 17484, tier: 'SSS', step: 8, of: 8 }],
  streak: { current: 0, longest: { length: 135, from: '2026-05-25', to: '2026-10-06' }, lastActive: '2026-11-21' },
  busiest: { date: '2026-09-25', count: 515 },
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  hours: Array(24).fill(1),
  languages: [{ name: 'TypeScript', color: '#3178c6', share: 0.616 }],
  dormant: { from: '2023-06-13', to: '2025-07-05', weeks: 108, contributions: 11 },
  weeks: [[{ date: '2025-07-06', count: 0, level: 0 }]],
  commits: [{ sha: '7a4bc8a', repo: 'a/b', at: '2026-11-21T13:27:35.000Z', message: 'fix: x' }],
  notifications: [{ kind: 'star', at: '2026-11-06T10:00:00Z', repo: 'FLOW' }],
  sources: { calendar: 'public', totals: 'private-aggregate', aggregateSyncedAt: '2026-11-23T02:00:00Z' },
};

test('builds the summary URL from the API endpoint', () => {
  assert.equal(summaryUrl('https://api.baodhg.id.vn'), 'https://api.baodhg.id.vn/v1/github/summary');
  assert.equal(summaryUrl(null), null);
});

test('accepts a well-formed summary and keeps nullable totals', () => {
  const parsed = parseGithubSummary(VALID);
  assert.equal(parsed?.totals.contributions, 27798);
  assert.equal(parseGithubSummary({ ...VALID, hours: null, languages: null, totals: { ...VALID.totals, commits: null } })?.hours, null);
});

test('drops a summary whose shape is wrong instead of drawing garbage', () => {
  assert.equal(parseGithubSummary(null), null);
  assert.equal(parseGithubSummary({ ...VALID, totals: { ...VALID.totals, contributions: '27798' } }), null);
  assert.equal(parseGithubSummary({ ...VALID, weeks: 'x' }), null);
  assert.equal(parseGithubSummary({ ...VALID, weeks: [[{ date: '2025-07-06', count: 0, level: 9 }]] }), null);
  assert.equal(parseGithubSummary({ ...VALID, hours: [1, 2] }), null);
  assert.equal(parseGithubSummary({ ...VALID, streak: undefined }), null);
});

test('returns null on a network error, an error status or a timeout, so the room keeps its baked screens', async () => {
  const failing = async () => { throw new TypeError('Failed to fetch'); };
  assert.equal(await loadGithubSummary({ endpoint: 'https://api', fetcher: failing as typeof fetch }), null);
  const unavailable = async () => new Response('{"error":"no_snapshot"}', { status: 503 });
  assert.equal(await loadGithubSummary({ endpoint: 'https://api', fetcher: unavailable as typeof fetch }), null);
  const hanging = (_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  const started = Date.now();
  assert.equal(await loadGithubSummary({ endpoint: 'https://api', fetcher: hanging as typeof fetch, timeoutMs: 30 }), null);
  assert.ok(Date.now() - started < 1000);
  const broken = async () => new Response('not json', { status: 200 });
  assert.equal(await loadGithubSummary({ endpoint: 'https://api', fetcher: broken as typeof fetch }), null);
});

test('loads and parses a good response, and does nothing without an endpoint', async () => {
  let asked = '';
  const ok = async (input: RequestInfo | URL) => ((asked = String(input)), Response.json(VALID));
  assert.equal((await loadGithubSummary({ endpoint: 'https://api.baodhg.id.vn', fetcher: ok as typeof fetch }))?.rank.level, 'A-');
  assert.equal(asked, 'https://api.baodhg.id.vn/v1/github/summary');
  assert.equal(await loadGithubSummary({ endpoint: null, fetcher: ok as typeof fetch }), null);
});
