import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { StatsError } from './errors.mjs';
import { GENERATED_MARKER } from './filters.mjs';
import { checkOrganisations, collectCommits, createClient, ownedRepos, searchCount, uniqueCommits } from './github.mjs';
import { buildPayload, codebaseLanguages } from './payload.mjs';
import { aggregateWritten, bigBlobs, mirrorFolders, parseLog } from './written.mjs';

const run = promisify(execFile);
const MAX_MISSING_SHARE = 0.05;

function required(name) {
  const value = process.env[name];
  if (!value) throw new StatsError(`${name} is not set`);
  return value;
}

function git(args, options = {}) {
  const result = spawnSync('git', args, { ...(options.binary ? {} : { encoding: 'utf8' }), maxBuffer: 4096e6, input: options.input });
  if (result.status !== 0) throw new StatsError(`Git operation failed (exit ${result.status ?? 'unknown'})`);
  return result.stdout;
}

function blobHeads(dir, ids) {
  if (ids.length === 0) return new Map();
  const out = git(['--git-dir', dir, 'cat-file', '--batch'], { input: `${ids.join('\n')}\n`, binary: true });
  const heads = new Map();
  let offset = 0;
  while (offset < out.length) {
    const end = out.indexOf(10, offset);
    const [id, type, size] = out.subarray(offset, end).toString().split(' ');
    if (type === 'missing' || !size) {
      offset = end + 1;
      continue;
    }
    heads.set(id, out.subarray(end + 1, end + 1 + Math.min(Number(size), 600)).toString('utf8'));
    offset = end + 1 + Number(size) + 1;
  }
  return heads;
}

async function main() {
  const token = required('STATS_GITHUB_TOKEN');
  const endpoint = required('STATS_ENDPOINT').replace(/\/+$/, '');
  const ingest = required('STATS_INGEST_TOKEN');
  delete process.env.STATS_GITHUB_TOKEN;
  delete process.env.STATS_INGEST_TOKEN;
  const config = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
  const client = createClient({ token });
  const viewer = await client.request('/user');
  await checkOrganisations(client);
  const search = (query, perPage, page) => client.request(`/search/commits?q=${encodeURIComponent(query)}&per_page=${perPage}&page=${page}&sort=committer-date&order=asc`, { search: true });
  const commits = uniqueCommits(await collectCommits(search, viewer.login, Date.parse(viewer.created_at.slice(0, 10)), Date.now()));
  const counts = {
    pullRequests: await searchCount(client, `author:${viewer.login} type:pr`),
    merged: await searchCount(client, `author:${viewer.login} type:pr is:merged`),
    issues: await searchCount(client, `author:${viewer.login} type:issue`),
    reviews: await searchCount(client, `reviewed-by:${viewer.login} type:pr -author:${viewer.login}`),
  };
  const owned = await ownedRepos(client);
  const repos = [...new Set([...commits.filter((commit) => !commit.fork).map((commit) => commit.repo), ...owned])];
  const wanted = new Set(commits.filter((commit) => commit.parents <= 1).map((commit) => commit.sha));
  const work = mkdtempSync(join(tmpdir(), 'github-stats-'));
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  if (process.env.GITHUB_ACTIONS === 'true') console.log(`::add-mask::${basic}`);
  const cloneEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'http.https://github.com/.extraHeader',
    GIT_CONFIG_VALUE_0: `Authorization: Basic ${basic}`,
  };
  try {
    const changes = [];
    const generated = new Set();
    const found = new Set();
    const trees = join(work, 'trees');
    mkdirSync(trees, { recursive: true });
    let codebaseRepos = 0;
    for (const [index, repo] of repos.entries()) {
      const dir = join(work, `repo-${index}.git`);
      try {
        await run('git', ['clone', '--bare', '--quiet', `https://github.com/${repo}.git`, dir], { env: cloneEnv, maxBuffer: 64e6 });
      } catch (error) {
        throw new StatsError(`could not clone repository #${index + 1} (exit ${Number.isInteger(error.code) ? error.code : 'unknown'})`);
      }
      const log = git(['--git-dir', dir, 'log', '--all', '--no-merges', '--raw', '--numstat', '--no-renames', '--abbrev=40', '--format=@@%H\t%aI']);
      const parsed = parseLog(log, wanted, repo);
      for (const change of parsed) found.add(change.sha);
      for (const [id, head] of blobHeads(dir, bigBlobs(parsed))) if (GENERATED_MARKER.test(head)) generated.add(id);
      changes.push(...parsed);
      if (owned.includes(repo)) {
        const head = spawnSync('git', ['--git-dir', dir, 'rev-parse', '--verify', '--quiet', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
        if (head) {
          const tree = join(trees, `repo-${index}`);
          mkdirSync(tree, { recursive: true });
          git(['-c', 'core.longpaths=true', '--git-dir', dir, '--work-tree', tree, 'checkout', '-f', 'HEAD', '--', '.']);
          for (const folder of mirrorFolders(repo, config.mirrors ?? [])) rmSync(join(tree, folder), { recursive: true, force: true });
          codebaseRepos += 1;
        }
      }
      rmSync(dir, { recursive: true, force: true });
    }
    const missing = [...wanted].filter((sha) => !found.has(sha)).length;
    console.log(`commits ${commits.length} · without merges ${wanted.size} · not found in clones ${missing} · repositories ${repos.length}`);
    if (wanted.size && missing / wanted.size > MAX_MISSING_SHARE) throw new StatsError(`${missing} of ${wanted.size} searched commits are missing from the clones`);
    const written = aggregateWritten(changes, { mirrors: config.mirrors ?? [], generated });
    const scc = await run(process.env.SCC_PATH ?? 'scc', ['--format', 'json', '--no-cocomo', '--no-duplicates', '--no-gen', '--no-min', '--exclude-dir', 'node_modules,dist,build,vendor,.next,obj,.git', trees], { maxBuffer: 256e6 });
    const codebase = { repositories: codebaseRepos, ...codebaseLanguages(JSON.parse(scc.stdout)) };
    const payload = buildPayload({ syncedAt: new Date().toISOString(), commits, counts, written, codebase });
    console.log(`written +${written.code.additions} −${written.code.deletions} · removed ${JSON.stringify(written.removed)} · codebase ${codebase.code} lines in ${codebaseRepos} repositories`);
    const response = await fetch(`${endpoint}/v1/github/loc`, { method: 'POST', headers: { authorization: `Bearer ${ingest}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if (!response.ok) throw new StatsError(`the stats endpoint answered ${response.status}`);
    console.log('sent');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof StatsError ? error.message : 'Stats processing failed');
  process.exit(1);
});
