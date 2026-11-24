import { OTHER, classify, languageOf, sundayOf } from './filters.mjs';

const ZERO = '0'.repeat(40);

export function parseLog(text, wanted, repo) {
  const changes = [];
  let commit = null;
  let blobs = new Map();
  for (const line of text.split('\n')) {
    if (line.startsWith('@@')) {
      const [sha, at] = line.slice(2).split('\t');
      commit = wanted.has(sha) ? { sha, at } : null;
      blobs = new Map();
      continue;
    }
    if (!commit || !line) continue;
    if (line.startsWith(':')) {
      const [meta, path] = line.split('\t');
      const parts = meta.split(' ');
      blobs.set(path, { before: parts[2], after: parts[3] });
      continue;
    }
    const [a, d, path] = line.split('\t');
    if (a === '-' || d === '-' || !path) continue;
    const blob = blobs.get(path) ?? { before: ZERO, after: ZERO };
    changes.push({ repo, sha: commit.sha, at: commit.at, path, additions: Number(a), deletions: Number(d), key: blob.after !== ZERO ? `n${blob.after}` : `d${blob.before}`, after: blob.after });
  }
  return changes;
}

export function aggregateWritten(changes, { mirrors = [], generated = new Set() } = {}) {
  const sorted = [...changes].sort((x, y) => x.at.localeCompare(y.at) || x.sha.localeCompare(y.sha) || x.path.localeCompare(y.path));
  const seenPaths = new Set();
  const seenBlobs = new Set();
  const commits = new Set();
  const removed = { noise: 0, generated: 0, duplicates: 0, mirrors: 0 };
  const docs = { additions: 0, deletions: 0 };
  const code = { additions: 0, deletions: 0 };
  const weeks = new Map();
  const languages = new Map();
  for (const change of sorted) {
    const once = `${change.sha}:${change.path}`;
    if (seenPaths.has(once)) continue;
    seenPaths.add(once);
    if (mirrors.some((mirror) => mirror.repo === change.repo && change.path.startsWith(mirror.path))) {
      removed.mirrors += change.additions;
      continue;
    }
    const kind = classify(change.path);
    if (kind === 'noise') {
      removed.noise += change.additions;
      continue;
    }
    if (generated.has(change.after)) {
      removed.generated += change.additions;
      continue;
    }
    if (seenBlobs.has(change.key)) {
      removed.duplicates += change.additions;
      continue;
    }
    seenBlobs.add(change.key);
    if (kind === 'docs') {
      docs.additions += change.additions;
      docs.deletions += change.deletions;
      continue;
    }
    commits.add(change.sha);
    code.additions += change.additions;
    code.deletions += change.deletions;
    const week = sundayOf(change.at);
    const bucket = weeks.get(week) ?? { week, additions: 0, deletions: 0 };
    bucket.additions += change.additions;
    bucket.deletions += change.deletions;
    weeks.set(week, bucket);
    const language = languageOf(change.path);
    const entry = languages.get(language.name) ?? { ...language, additions: 0 };
    entry.additions += change.additions;
    languages.set(language.name, entry);
  }
  return { code, docs, removed, commits: commits.size, weeks: [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)), languages: [...languages.values()] };
}

export function languageShares(languages, top = 5) {
  const total = languages.reduce((sum, language) => sum + language.additions, 0);
  if (total === 0) return [];
  const ranked = languages.filter((language) => language.name !== OTHER.name).sort((a, b) => b.additions - a.additions).slice(0, top);
  const shares = ranked.map((language) => ({ name: language.name, color: language.color, share: language.additions / total }));
  const rest = 1 - shares.reduce((sum, language) => sum + language.share, 0);
  return rest > 0.0005 ? [...shares, { name: OTHER.name, color: OTHER.color, share: rest }] : shares;
}

export function bigBlobs(changes, minimum = 300) {
  return [...new Set(changes.filter((change) => change.additions >= minimum && change.after !== ZERO).map((change) => change.after))];
}

export function mirrorFolders(repo, mirrors) {
  return mirrors
    .filter((mirror) => mirror.repo === repo)
    .map((mirror) => mirror.path.replace(/\/+$/, ''))
    .filter((path) => path && !path.split('/').some((part) => part === '..' || part === ''));
}
