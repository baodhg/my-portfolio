import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compact, flowSummaryUrl, flowView, loadFlowSummary, parseFlowSummary, type FlowSummary } from './summary.ts';

const SAMPLE: FlowSummary = {
  syncedAt: '2026-12-11T05:00:00.000Z',
  npm: { package: 'flow-harness', total: 2934, last30: 1698, since: '2026-11-05', weeks: [{ week: '2026-11-30', downloads: 400 }, { week: '2026-12-07', downloads: 120 }] },
  github: { stars: 2, forks: 0, openIssues: 1, releases: 25, latestRelease: 'v1.5.0', releasedAt: '2026-12-11T08:09:31Z', merged: 80, pushedAt: null },
  usage: { since: '2026-11-12', until: '2026-12-11', installs: 3, skills: [{ skill: 'flow', sessions: 40, claude: 10, codex: 30 }, { skill: 'flow-review', sessions: 10, claude: 4, codex: 6 }, { skill: 'flow-report', sessions: 0, claude: 0, codex: 0 }] },
  achievements: [{ happenedOn: '2026-12-11', project: 'flow', title: 'Input tokens down on M tasks', metric: 'input tokens', value: -60, unit: '%', link: null }],
};

test('reads the API answer and turns it into tiles, skill bars, weeks and achievements', () => {
  const parsed = parseFlowSummary(JSON.parse(JSON.stringify(SAMPLE)));
  assert.ok(parsed);
  const view = flowView(parsed);
  assert.deepEqual(view.tiles.map((tile) => tile.value), ['2.9k', '25', '80', '3']);
  assert.equal(view.tiles[0]?.note, '1.7k / 30d');
  assert.deepEqual(view.skills, [{ name: 'flow', sessions: '40', share: 1 }, { name: 'flow-review', sessions: '10', share: 0.25 }]);
  assert.equal(view.weekPeak, 400);
  assert.deepEqual(view.achievements, [{ date: '2026-12-11', title: 'Input tokens down on M tasks', figure: '-60% input tokens' }]);
});

test('shows dashes instead of invented numbers when a source is missing', () => {
  const view = flowView({ ...SAMPLE, github: null, usage: null });
  assert.deepEqual(view.tiles.map((tile) => tile.value), ['2.9k', '–', '–', '–']);
  assert.deepEqual(view.skills, []);
});

test('refuses an answer of the wrong shape', () => {
  assert.equal(parseFlowSummary({ ...SAMPLE, npm: { total: 'many' } }), null);
  assert.equal(parseFlowSummary(null), null);
});

test('loads from the API and gives up quietly when it is down', async () => {
  assert.equal(flowSummaryUrl('https://api.example/'), 'https://api.example/v1/flow/summary');
  assert.equal(flowSummaryUrl(null), null);
  const ok = await loadFlowSummary({ endpoint: 'https://api.example', fetcher: async () => new Response(JSON.stringify(SAMPLE)) });
  assert.equal(ok?.npm.total, 2934);
  assert.equal(await loadFlowSummary({ endpoint: 'https://api.example', fetcher: async () => new Response('down', { status: 503 }) }), null);
});

test('compact numbers stay short', () => {
  assert.deepEqual([compact(7), compact(1698), compact(15400), compact(2_500_000)], ['7', '1.7k', '15k', '2.5M']);
});
