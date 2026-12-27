import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const fixture = `
  let now = Date.now();
  Date.now = () => (now += 4000);
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    if (path === '/v1/github/loc') {
      if (options.headers.authorization !== 'Bearer sample-ingest') return new Response(null, { status: 401 });
      if (process.env.MODE === 'ok') return new Response(null, { status: 204 });
      return new Response('private body', { status: 503 });
    }
    if (path === '/user' && process.env.MODE === 'malformed') return new Response('private body');
    if (path === '/user') return Response.json({ login: 'demo', created_at: '2020-01-01' });
    if (path === '/user/memberships/orgs') return Response.json([]);
    if (path === '/user/repos') return Response.json([{ full_name: 'demo/private-repo' }]);
    return Response.json({ total_count: 0 });
  };
  await import('./src/run.mjs');
`;

function runStats(mode, extra = {}) {
  const bin = mkdtempSync(join(tmpdir(), 'stats-test-'));
  try {
    const script = `#!/bin/sh
if [ -n "$STATS_GITHUB_TOKEN$STATS_INGEST_TOKEN$STATS_MIRRORS" ]; then exit 4; fi
case "$*" in
  *clone*)
    case "$*" in *Basic*|*sample-git*) exit 5;; esac
    [ "$GIT_CONFIG_KEY_0" = "http.https://github.com/.extraHeader" ] || exit 6
    [ "$GIT_CONFIG_COUNT" = 1 ] || exit 7
    if [ "$MODE" = clone ]; then
      echo "private-repo $EXPECTED" >&2
      exit 128
    fi
    [ "$GIT_CONFIG_VALUE_0" = "$EXPECTED" ] || exit 2
    ;;
  *--no-cocomo*)
    [ -z "$GIT_CONFIG_VALUE_0" ] || exit 3
    if [ "$MODE" = scc ]; then echo "private source" >&2; exit 8; fi
    echo '[]'
    ;;
  *) [ -z "$GIT_CONFIG_VALUE_0" ] || exit 3;;
esac
`;
    for (const name of ['git', 'scc']) writeFileSync(join(bin, name), script, { mode: 0o700 });
    return spawnSync(process.execPath, ['--input-type=module', '--eval', fixture], {
      cwd: new URL('../', import.meta.url),
      encoding: 'utf8',
      env: {
        PATH: bin, MODE: mode, STATS_GITHUB_TOKEN: 'sample-git', STATS_INGEST_TOKEN: 'sample-ingest', STATS_MIRRORS: '[]',
        STATS_ENDPOINT: 'https://api.example', EXPECTED: 'Authorization: Basic ' + Buffer.from('x-access-token:sample-git').toString('base64'),
        ...extra,
      },
    });
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
}

test('lỗi clone chỉ ghi số thứ tự và mã thoát, không in stderr hay Basic', () => {
  const result = runStats('clone');
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), 'could not clone repository #1 (exit 128)');
  assert.equal(result.stdout, '');
});

test('chỉ clone nhận header Git và lỗi gửi thống kê không ghi body', () => {
  const result = runStats('upload');
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), 'the stats endpoint answered 503');
  assert.doesNotMatch(result.stdout, /private|Basic|sample-/);
});

test('lỗi phân tích phản hồi và mã nguồn không làm lộ nội dung trong log', () => {
  for (const mode of ['malformed', 'scc']) {
    const result = runStats(mode);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stdout + result.stderr, /private|Basic|sample-/);
    assert.match(result.stderr, /failed/);
  }
});

test('thống kê vẫn được gửi khi clone và xác thực thành công', () => {
  const result = runStats('ok');
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /sent\s*$/);
});

test('thiếu hoặc hỏng danh sách bản sao thì dừng mà không ghi nội dung', () => {
  assert.equal(runStats('ok', { STATS_MIRRORS: '' }).stderr.trim(), 'STATS_MIRRORS is not set');
  const broken = runStats('ok', { STATS_MIRRORS: '[private-repo' });
  assert.equal(broken.status, 1);
  assert.equal(broken.stderr.trim(), 'Stats processing failed');
});
