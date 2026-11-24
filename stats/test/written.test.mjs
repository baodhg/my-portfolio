import assert from 'node:assert/strict';
import { test } from 'node:test';

import { aggregateWritten, languageShares, parseLog } from '../src/written.mjs';

const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40), Z = '0'.repeat(40);
const LOG = [
  '@@1111111111111111111111111111111111111111\t2025-07-07T10:00:00+07:00',
  `:000000 100644 ${Z} ${A} A\tsrc/app.ts`,
  `:000000 100644 ${Z} ${B} A\tpackage-lock.json`,
  `:000000 100644 ${Z} ${C} A\tREADME.md`,
  '120\t0\tsrc/app.ts',
  '9000\t0\tpackage-lock.json',
  '10\t0\tREADME.md',
  '-\t-\tlogo.png',
  '@@2222222222222222222222222222222222222222\t2025-07-14T10:00:00+07:00',
  `:100644 100644 ${A} ${'d'.repeat(40)} M\tsrc/app.ts`,
  '5\t3\tsrc/app.ts',
  '@@9999999999999999999999999999999999999999\t2025-07-14T11:00:00+07:00',
  '50\t0\tsrc/ignored.ts',
  '',
].join('\n');
const WANTED = new Set(['1111111111111111111111111111111111111111', '2222222222222222222222222222222222222222']);

test('reads numstat with blob ids and skips commits we did not author', () => {
  const changes = parseLog(LOG, WANTED, 'acme/app');
  assert.equal(changes.length, 4);
  assert.ok(changes.every((change) => change.sha !== '9'.repeat(40)));
  assert.equal(changes[0]?.key, `n${A}`);
});

test('counts code by week and language, files docs apart and drops lockfiles', () => {
  const written = aggregateWritten(parseLog(LOG, WANTED, 'acme/app'));
  assert.deepEqual(written.code, { additions: 125, deletions: 3 });
  assert.deepEqual(written.docs, { additions: 10, deletions: 0 });
  assert.equal(written.removed.noise, 9000);
  assert.deepEqual(written.weeks, [{ week: '2025-07-06', additions: 120, deletions: 0 }, { week: '2025-07-13', additions: 5, deletions: 3 }]);
  assert.equal(written.commits, 2);
});

test('counts the same commit and the same file content once across copied repositories', () => {
  const original = parseLog(LOG, WANTED, 'acme/app');
  const copy = parseLog(LOG, WANTED, 'acme/app-copy');
  const sameSha = aggregateWritten([...original, ...copy]);
  assert.equal(sameSha.code.additions, 125);
  const rewritten = copy.map((change) => ({ ...change, sha: change.sha.replace(/^1/, '3'), at: change.at.replace('2025-07-07', '2025-07-08') }));
  const sameBlob = aggregateWritten([...original, ...rewritten]);
  assert.equal(sameBlob.code.additions, 125);
  assert.equal(sameBlob.removed.duplicates, 130);
});

test('leaves out mirrored folders and generated files', () => {
  const changes = parseLog(LOG, WANTED, 'me/encyclopedia');
  assert.equal(aggregateWritten(changes, { mirrors: [{ repo: 'me/encyclopedia', path: 'src/' }] }).code.additions, 0);
  assert.equal(aggregateWritten(changes, { generated: new Set([A]) }).code.additions, 5);
});

test('never lets a repository name or file path into the aggregate', () => {
  const written = aggregateWritten(parseLog(LOG, WANTED, 'secret-org/secret-repo'));
  const text = JSON.stringify({ ...written, languages: languageShares(written.languages) });
  assert.doesNotMatch(text, /secret|src\/app|README|package-lock/);
});

test('splits language shares into the top five plus Other', () => {
  const shares = languageShares([{ name: 'TypeScript', color: '#3178c6', additions: 60 }, { name: 'Go', color: '#00ADD8', additions: 30 }, { name: 'Other', color: '#3a4150', additions: 10 }]);
  assert.deepEqual(shares.map((s) => [s.name, Number(s.share.toFixed(2))]), [['TypeScript', 0.6], ['Go', 0.3], ['Other', 0.1]]);
});

test('names the mirrored folders to strip from a checkout before counting the codebase', async () => {
  const { mirrorFolders } = await import('../src/written.mjs');
  const mirrors = [{ repo: 'me/encyclopedia', path: 'code/' }, { repo: 'me/other', path: 'vendor-copy/' }];
  assert.deepEqual(mirrorFolders('me/encyclopedia', mirrors), ['code']);
  assert.deepEqual(mirrorFolders('me/app', mirrors), []);
  assert.deepEqual(mirrorFolders('me/encyclopedia', [{ repo: 'me/encyclopedia', path: '../escape/' }]), []);
});
