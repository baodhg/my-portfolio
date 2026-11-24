import { alignLocWeeks, type Aggregate } from './ingest.ts';
import { buildSnapshot, type Snapshot, type YearCalendar } from './snapshot.ts';
import type { GithubStore } from './store.ts';

export interface RecentCommit {
  sha: string;
  repo: string;
  at: string;
  message: string;
}

export interface RecentStar {
  repo: string;
  at: string;
}

export interface RecentMerge {
  repo: string;
  number: number;
  title: string;
  at: string;
}

export interface RecentFollower {
  at: string;
  total: number;
  gained: number;
}

export interface GithubRecord {
  takenAt: string;
  snapshot: Snapshot;
  recent: { commits: RecentCommit[]; stars: RecentStar[]; merged: RecentMerge[]; followers: RecentFollower[] };
  loc?: (Aggregate['loc'] & { syncedAt: string }) | null;
}

const GRAPHQL = 'https://api.github.com/graphql';
const API = 'https://api.github.com';
const RECENT_COMMITS = 20;
const RECENT_STARS = 10;
const RECENT_FOLLOWERS = 5;
const RECENT_MERGES = 5;

const PROFILE_QUERY = `query ($login: String!, $merged: String!) {
  user(login: $login) {
    login
    createdAt
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, first: 100) {
      totalCount
      nodes { name isPrivate stargazerCount stargazers(first: ${RECENT_STARS}, orderBy: { field: STARRED_AT, direction: DESC }) { edges { starredAt } } }
    }
    pullRequests { totalCount }
    merged: pullRequests(states: MERGED) { totalCount }
    issues { totalCount }
    contributionsCollection { contributionYears }
  }
  mergedPullRequests: search(query: $merged, type: ISSUE, first: 20) {
    nodes { ... on PullRequest { title number mergedAt repository { nameWithOwner isPrivate } } }
  }
}`;

interface ProfileData {
  user: {
    login: string;
    createdAt: string;
    followers: { totalCount: number };
    repositories: { totalCount: number; nodes: ({ name: string; isPrivate: boolean; stargazerCount: number; stargazers: { edges: ({ starredAt: string } | null)[] } } | null)[] };
    pullRequests: { totalCount: number };
    merged: { totalCount: number };
    issues: { totalCount: number };
    contributionsCollection: { contributionYears: number[] };
  } | null;
  mergedPullRequests: { nodes: ({ title?: string; number?: number; mergedAt?: string; repository?: { nameWithOwner: string; isPrivate: boolean } } | null)[] };
}

type CalendarData = { user: Record<string, { totalPullRequestReviewContributions: number; contributionCalendar: YearCalendar }> | null };

interface CommitSearch {
  total_count: number;
  incomplete_results?: boolean;
  items: { sha: string; commit: { message: string; author: { date: string } | null }; repository: { full_name: string; private: boolean } }[];
}

export function vietnamDate(now: Date): string {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

function headers(token: string): HeadersInit {
  return { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'baodhg-api', 'x-github-api-version': '2022-11-28' };
}

async function expectOk(response: Response, what: string): Promise<Response> {
  if (!response.ok) throw new Error(`GitHub ${what} failed: ${response.status} ${(await response.text()).slice(0, 200)}`);
  return response;
}

const ORGANISATION_POLICY = /organization (forbids access|has enabled OAuth App access restrictions|has an IP allow list)|SAML enforcement/i;

async function graphql<T>(fetcher: typeof fetch, token: string, query: string, variables: Record<string, unknown>, log: (line: string) => void): Promise<T> {
  const response = await expectOk(await fetcher(GRAPHQL, { method: 'POST', headers: { ...headers(token), 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) }), 'GraphQL');
  const body = await response.json<{ data?: T; errors?: { message: string; type?: string }[] }>();
  const errors = body.errors ?? [];
  const policyOnly = errors.length > 0 && body.data && errors.every((error) => error.type === 'FORBIDDEN' || ORGANISATION_POLICY.test(error.message));
  if (errors.length && !policyOnly) throw new Error(`GitHub GraphQL failed: ${errors.map((error) => error.message).join('; ')}`);
  if (policyOnly) log(`github refresh: skipping data an organisation hides from this token: ${[...new Set(errors.map((error) => error.message))].join('; ').slice(0, 300)}`);
  if (!body.data) throw new Error('GitHub GraphQL returned no data');
  return body.data;
}

function calendarQuery(years: number[]): string {
  const fields = years
    .filter((year) => Number.isInteger(year) && year > 2000 && year < 3000)
    .map((year) => `y${year}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${year}-12-31T23:59:59Z") { totalPullRequestReviewContributions contributionCalendar { weeks { contributionDays { date contributionCount contributionLevel } } } }`);
  return `query ($login: String!) { user(login: $login) { ${fields.join(' ')} } }`;
}

export async function fetchGithub(options: { token: string; login: string; fetcher: typeof fetch; aggregate: Aggregate | null; now: Date; log?: (line: string) => void }): Promise<GithubRecord> {
  const { token, login, fetcher, now } = options;
  const log = options.log ?? console.warn;
  const profileData = await graphql<ProfileData>(fetcher, token, PROFILE_QUERY, { login, merged: `author:${login} is:pr is:merged is:public sort:updated-desc` }, log);
  const user = profileData.user;
  if (!user) throw new Error(`GitHub user ${login} not found`);
  const years = [...user.contributionsCollection.contributionYears].sort((a, b) => a - b);
  const calendarData = await graphql<CalendarData>(fetcher, token, calendarQuery(years), { login }, log);
  const collections = Object.values(calendarData.user ?? {});
  if (years.length === 0 || collections.length !== years.length) throw new Error(`GitHub returned calendars for ${collections.length} of ${years.length} years`);
  const publicRepos = user.repositories.nodes.filter((repo): repo is NonNullable<typeof repo> => repo !== null && !repo.isPrivate);
  const query = new URLSearchParams({ q: `author:${login} is:public`, sort: 'author-date', order: 'desc', per_page: String(RECENT_COMMITS) });
  const search = await (await expectOk(await fetcher(`${API}/search/commits?${query}`, { headers: headers(token) }), 'commit search')).json<CommitSearch>();
  if (search.incomplete_results) throw new Error('GitHub commit search returned incomplete results');
  const snapshot = buildSnapshot({
    profile: {
      login: user.login,
      createdAt: user.createdAt,
      followers: user.followers.totalCount,
      repositories: user.repositories.totalCount,
      stars: publicRepos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
      pullRequests: user.pullRequests.totalCount,
      merged: user.merged.totalCount,
      issues: user.issues.totalCount,
      reviews: collections.reduce((sum, collection) => sum + collection.totalPullRequestReviewContributions, 0),
      commits: search.total_count,
    },
    calendars: collections.map((collection) => collection.contributionCalendar),
    aggregate: options.aggregate,
    today: vietnamDate(now),
  });
  const commits = search.items
    .filter((item) => !item.repository.private && item.commit.author)
    .map((item) => ({ sha: item.sha.slice(0, 7), repo: item.repository.full_name, at: new Date(item.commit.author?.date ?? 0).toISOString(), message: (item.commit.message.split('\n')[0] ?? '').slice(0, 120) }));
  const stars = publicRepos
    .flatMap((repo) => repo.stargazers.edges.flatMap((edge) => (edge?.starredAt ? [{ repo: repo.name, at: edge.starredAt }] : [])))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, RECENT_STARS);
  const merged = profileData.mergedPullRequests.nodes
    .filter((node): node is Required<NonNullable<typeof node>> => Boolean(node?.repository && !node.repository.isPrivate && node.mergedAt && node.title && node.number))
    .map((node) => ({ repo: node.repository.nameWithOwner, number: node.number, title: node.title.slice(0, 120), at: node.mergedAt }))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, RECENT_MERGES);
  const aggregate = options.aggregate;
  const loc = aggregate
    ? { syncedAt: aggregate.syncedAt, written: { ...aggregate.loc.written, weeks: alignLocWeeks(aggregate.loc.written.weeks, snapshot.weeks.map((week) => week[0]?.date ?? '')) }, codebase: aggregate.loc.codebase }
    : null;
  return { takenAt: now.toISOString(), snapshot, recent: { commits, stars, merged, followers: [] }, loc };
}

export function followerEvents(previous: unknown, record: GithubRecord): RecentFollower[] {
  const before = previous as Partial<GithubRecord> | undefined;
  const earlier = Array.isArray(before?.recent?.followers) ? before.recent.followers : [];
  const was = before?.snapshot?.totals?.followers;
  const now = record.snapshot.totals.followers;
  const gained = typeof was === 'number' && now > was ? [{ at: record.takenAt, total: now, gained: now - was }] : [];
  return [...gained, ...earlier].slice(0, RECENT_FOLLOWERS);
}

export async function refreshGithub(options: {
  token: string | undefined;
  login: string;
  store: GithubStore;
  fetcher?: typeof fetch;
  aggregate?: () => Promise<Aggregate | null>;
  now?: Date;
  log?: (line: string) => void;
}): Promise<boolean> {
  const log = options.log ?? console.error;
  if (!options.token) {
    log('github refresh skipped: GITHUB_TOKEN is not set');
    return false;
  }
  try {
    const record = await fetchGithub({
      token: options.token,
      login: options.login,
      fetcher: options.fetcher ?? ((input, init) => fetch(input, init)),
      aggregate: options.aggregate ? await options.aggregate() : null,
      now: options.now ?? new Date(),
      log,
    });
    const [previous] = await options.store.recentSnapshots(1);
    record.recent.followers = followerEvents(previous, record);
    await options.store.saveSnapshot(record);
    return true;
  } catch (error) {
    log(`github refresh failed, keeping the previous snapshot: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}
