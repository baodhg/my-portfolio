import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkOrganisations, collectCommits, createClient, uniqueCommits } from '../src/github.mjs';

const DAY = 864e5;
const start = Date.parse('2025-01-01'), end = Date.parse('2025-01-08');

function fakeSearch(perDay) {
  const asked = [];
  const search = async (query, perPage, page) => {
    asked.push(query);
    const [from, to] = query.split('committer-date:')[1].split('..').map((d) => Date.parse(d));
    const days = Math.round((to - from) / DAY) + 1;
    const total = days * perDay;
    const items = perPage === 1 ? [] : Array.from({ length: Math.min(100, total - (page - 1) * 100) }, (_, i) => ({ sha: `${from}-${page}-${i}`, repository: { full_name: 'a/b', fork: false }, commit: { author: { date: '2025-01-02T00:00:00Z' } }, parents: [{}] }));
    return { total_count: total, items };
  };
  return { search, asked };
}

test('splits the date range until each search stays under the 1000 result cap', async () => {
  const { search, asked } = fakeSearch(300);
  const rows = await collectCommits(search, 'baodhg', start, end, () => {});
  assert.equal(rows.length, 8 * 300);
  assert.ok(asked.some((query) => query.endsWith('2025-01-01..2025-01-04')));
});

test('fails loudly when a single day has more than 1000 commits', async () => {
  const { search } = fakeSearch(1500);
  await assert.rejects(collectCommits(search, 'baodhg', start, start, () => {}), /more than 1000 commits on 2025-01-01/);
});

test('counts a commit seen in two repositories once', () => {
  assert.equal(uniqueCommits([{ sha: 'x', repo: 'a/b' }, { sha: 'x', repo: 'a/c' }, { sha: 'y', repo: 'a/b' }]).length, 2);
});

test('báo số tổ chức từ chối token mà không ghi tên tổ chức', async () => {
  const fetcher = async (url) => {
    if (url.includes('/user/memberships/orgs')) return Response.json([{ organization: { login: 'open-org' } }, { organization: { login: 'sso-org' } }]);
    if (url.includes('/orgs/sso-org/')) return new Response('Resource protected by organization SAML enforcement', { status: 403 });
    return Response.json([]);
  };
  await assert.rejects(checkOrganisations(createClient({ token: 't', fetcher, spacingMs: 0 })), { message: 'GitHub access denied for 1 organisation(s) (SSO or token policy)' });
});

test('lỗi API GitHub không chứa đường dẫn riêng hoặc body', async () => {
  const client = createClient({ token: 't', fetcher: async () => new Response('private body', { status: 502 }) });
  await assert.rejects(client.request('/orgs/internal/repos'), { message: 'GitHub API answered 502', status: 502 });
});

test('waits and retries when GitHub rate limits a search', async () => {
  let calls = 0;
  const fetcher = async () => (++calls === 1 ? new Response('You have exceeded a secondary rate limit', { status: 403, headers: { 'retry-after': '0.01' } }) : Response.json({ total_count: 3 }));
  const client = createClient({ token: 't', fetcher, spacingMs: 0, log: () => {} });
  assert.deepEqual(await client.request('/search/issues?q=x', { search: true }), { total_count: 3 });
  assert.equal(calls, 2);
});
