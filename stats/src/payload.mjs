import { languageShares } from './written.mjs';
import { vietnamHour } from './filters.mjs';

const DOC_LANGUAGES = new Set(['Markdown', 'JSON', 'YAML', 'XML', 'Plain Text', 'TOML', 'CSV', 'License', 'Gitignore', 'ReStructuredText', 'SVG', 'XML Schema', 'JSONL', 'Docker ignore']);

export function codebaseLanguages(sccJson) {
  const rows = (Array.isArray(sccJson) ? sccJson : []).filter((row) => row && typeof row.Name === 'string' && !DOC_LANGUAGES.has(row.Name));
  const languages = rows.map((row) => ({ name: row.Name, code: Number(row.Code) || 0, files: Number(row.Count) || 0 })).sort((a, b) => b.code - a.code);
  return { code: languages.reduce((sum, language) => sum + language.code, 0), languages };
}

export function buildPayload({ syncedAt, commits, counts, written, codebase }) {
  const hours = Array(24).fill(0);
  for (const commit of commits) hours[vietnamHour(commit.at)] += 1;
  return {
    syncedAt,
    commits: commits.length,
    nonMergeCommits: commits.filter((commit) => commit.parents <= 1).length,
    pullRequests: counts.pullRequests,
    merged: counts.merged,
    issues: counts.issues,
    reviews: counts.reviews,
    repositories: new Set(commits.map((commit) => commit.repo)).size,
    hours,
    languages: languageShares(written.languages),
    loc: {
      written: { additions: written.code.additions, deletions: written.code.deletions, commits: written.commits, weeks: written.weeks },
      codebase: { repositories: codebase.repositories, code: codebase.code, languages: codebase.languages.slice(0, 40) },
    },
  };
}
