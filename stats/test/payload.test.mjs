import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildPayload, codebaseLanguages } from '../src/payload.mjs';

test('reads scc output, drops documentation languages and totals the code rows', () => {
  const result = codebaseLanguages([
    { Name: 'TypeScript', Code: 500, Count: 10 },
    { Name: 'Markdown', Code: 900, Count: 4 },
    { Name: 'Go', Code: 300, Count: 6 },
    { Name: 'JSON', Code: 50, Count: 2 },
  ]);
  assert.deepEqual(result, { code: 800, languages: [{ name: 'TypeScript', code: 500, files: 10 }, { name: 'Go', code: 300, files: 6 }] });
});

test('builds an aggregate-only payload with commit hours in Vietnam time', () => {
  const payload = buildPayload({
    syncedAt: '2026-11-24T03:30:00.000Z',
    commits: [{ sha: 'a', repo: 'secret-org/secret-repo', at: '2026-11-21T09:00:00Z', parents: 1 }, { sha: 'b', repo: 'baodhg/x', at: '2026-11-21T10:00:00Z', parents: 2 }],
    counts: { pullRequests: 4, merged: 3, issues: 2, reviews: 1 },
    written: { code: { additions: 10, deletions: 2 }, docs: { additions: 1, deletions: 0 }, commits: 1, weeks: [{ week: '2026-11-16', additions: 10, deletions: 2 }], languages: [{ name: 'TypeScript', color: '#3178c6', additions: 10 }] },
    codebase: { repositories: 1, code: 800, languages: [{ name: 'TypeScript', code: 800, files: 3 }] },
  });
  assert.equal(payload.commits, 2);
  assert.equal(payload.nonMergeCommits, 1);
  assert.equal(payload.repositories, 2);
  assert.equal(payload.hours[16], 1);
  assert.equal(payload.hours[17], 1);
  assert.doesNotMatch(JSON.stringify(payload), /secret|baodhg\/x|"sha"|"repo"/);
});
