import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compact, flowCard, flowSummaryUrl, loadFlowSummary, parseFlowSummary, type FlowSummary } from './summary.ts';

const daily = [0, 0, 993, 42, 18, 183, 15, 9, 20, 17, 6, 4, 6, 4, 15, 2, 2, 2, 3, 4, 18, 19, 10, 3, 313, 17, 16, 23, 2, 333, 333, 75, 19, 37, 164, 207];
const dayOf = (index: number) => new Date(Date.UTC(2026, 10, 4 + index)).toISOString().slice(0, 10);

const SAMPLE: FlowSummary = {
  syncedAt: '2026-12-11T09:00:36.588Z',
  npm: {
    package: 'flow-harness',
    total: 2934,
    last30: 1674,
    since: '2026-11-06',
    weeks: [{ week: '2026-11-30', downloads: 801 }],
    days: daily.map((downloads, index) => ({ day: dayOf(index), downloads })),
    best: { day: '2026-11-06', downloads: 993 },
  },
  github: { stars: 2, forks: 0, openIssues: 0, releases: 26, latestRelease: 'v1.5.1', releasedAt: '2026-12-11T08:38:09Z', merged: 82, pushedAt: null, releaseDays: ['2026-11-06', '2026-11-28', '2026-12-03', '2026-12-09'] },
  usage: {
    since: '2026-11-12',
    until: '2026-12-11',
    installs: 3,
    agents: { codex: 417, claude: 100 },
    skills: [
      { skill: 'flow', sessions: 109, agents: { codex: 95, claude: 14 } },
      { skill: 'flow-review', sessions: 70, agents: { codex: 67, claude: 3 } },
      { skill: 'flow-report', sessions: 0, agents: {} },
    ],
  },
  achievements: [],
  sources: { npm: 'live', github: 'live', usage: 'live' },
};

test('the card shows records, daily downloads from launch with release days, and skills by agent', () => {
  const parsed = parseFlowSummary(JSON.parse(JSON.stringify(SAMPLE)));
  assert.ok(parsed);
  const card = flowCard(parsed, { timeZone: 'Asia/Ho_Chi_Minh' });
  assert.deepEqual(card.records.map((r) => [r.label, r.value, r.note]), [
    ['Downloads', '2,934', 'since Nov 6'],
    ['Best day', '993', 'on launch day'],
    ['Releases', '26', 'latest v1.5.1'],
    ['Merged', '82', 'pull requests'],
  ]);
  assert.equal(card.days[0]?.day, '2026-11-06');
  assert.equal(card.days.length, 34);
  assert.deepEqual(card.peak, { index: 0, downloads: 993 });
  assert.deepEqual(card.days.filter((d) => d.release).map((d) => d.day), ['2026-11-06', '2026-11-28', '2026-12-03', '2026-12-09']);
  assert.deepEqual(card.axis.map((a) => a.text), ['Nov 6', 'Nov 28', 'Dec 9']);
  assert.deepEqual(card.agents, [{ id: 'codex', share: 81 }, { id: 'claude', share: 19 }]);
  assert.deepEqual(card.skills[0], { name: 'flow', total: 109, parts: [{ agent: 'codex', count: 95 }, { agent: 'claude', count: 14 }] });
  assert.equal(card.skills.length, 2);
  assert.deepEqual([card.sessions, card.skillCount, card.live, card.syncedAt], [517, 2, true, '16:00']);
});

test('npm has not counted the newest day yet when it reads zero, so the chart leaves it out', () => {
  const days = [...SAMPLE.npm.days!, { day: '2026-12-10', downloads: 0 }];
  const card = flowCard({ ...SAMPLE, npm: { ...SAMPLE.npm, days } });
  assert.equal(card.days.at(-1)?.day, '2026-12-09');
});

test('more than four agents keep the three busiest and fold the rest into Other', () => {
  const usage = { ...SAMPLE.usage!, agents: { codex: 50, claude: 20, agy: 15, grok: 10, gemini: 5 }, skills: [{ skill: 'flow', sessions: 100, agents: { codex: 50, claude: 20, agy: 15, grok: 10, gemini: 5 } }] };
  const card = flowCard({ ...SAMPLE, usage });
  assert.deepEqual(card.agents.map((a) => a.id), ['codex', 'claude', 'agy', 'other']);
  assert.deepEqual(card.agents.map((a) => a.share), [50, 20, 15, 15]);
  assert.deepEqual(card.skills[0]?.parts.at(-1), { agent: 'other', count: 15 });
});

test('missing sources give dashes and an empty skill list, never invented numbers', () => {
  const card = flowCard({ ...SAMPLE, github: null, usage: null, npm: { ...SAMPLE.npm, days: [], best: null }, sources: { npm: 'live', github: 'missing', usage: 'missing' } });
  assert.deepEqual(card.records.map((r) => r.value), ['2,934', '–', '–', '–']);
  assert.deepEqual([card.days, card.skills, card.agents, card.peak, card.live], [[], [], [], null, false]);
});

test('an answer from before agents were tracked still parses', () => {
  const old = { ...SAMPLE, npm: { ...SAMPLE.npm, days: undefined, best: undefined }, usage: { since: 'a', until: 'b', installs: 1, skills: [{ skill: 'flow', sessions: 3, claude: 1, codex: 2 }] } };
  const parsed = parseFlowSummary(JSON.parse(JSON.stringify(old)));
  assert.ok(parsed);
  assert.equal(flowCard(parsed).skills[0]?.total, 3);
});

test('refuses an answer of the wrong shape', () => {
  assert.equal(parseFlowSummary({ ...SAMPLE, npm: { total: 'many' } }), null);
  assert.equal(parseFlowSummary({ ...SAMPLE, npm: { ...SAMPLE.npm, days: [{ day: 1 }] } }), null);
  assert.equal(parseFlowSummary({ ...SAMPLE, usage: { ...SAMPLE.usage, agents: { codex: 'lots' } } }), null);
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
