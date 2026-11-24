const API = 'https://api.github.com';
const DAY = 864e5;
export const SEARCH_LIMIT = 1000;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isoDay = (time) => new Date(time).toISOString().slice(0, 10);

export function createClient({ token, fetcher = fetch, spacingMs = 3000, log = console.error }) {
  let last = 0;
  async function request(path, { search = false, attempt = 0 } = {}) {
    if (search) {
      const wait = last + spacingMs - Date.now();
      if (wait > 0) await pause(wait);
      last = Date.now();
    }
    const response = await fetcher(path.startsWith('http') ? path : `${API}${path}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'github-stats', 'x-github-api-version': '2022-11-28' },
    });
    if ((response.status === 403 || response.status === 429) && attempt < 6) {
      const body = await response.text();
      if (/rate limit/i.test(body)) {
        const retry = Number(response.headers.get('retry-after')) || 30 * (attempt + 1);
        log(`rate limited, waiting ${retry}s`);
        await pause(retry * 1000);
        return request(path, { search, attempt: attempt + 1 });
      }
      throw Object.assign(new Error(`GitHub ${path.split('?')[0]} answered ${response.status}`), { status: response.status });
    }
    if (!response.ok) throw Object.assign(new Error(`GitHub ${path.split('?')[0]} answered ${response.status}`), { status: response.status });
    return response.json();
  }
  return { request };
}

export async function collectCommits(search, login, from, to, log = console.error) {
  const query = `author:${login} committer-date:${isoDay(from)}..${isoDay(to)}`;
  const total = (await search(query, 1, 1)).total_count;
  if (total > SEARCH_LIMIT) {
    if (to - from < DAY) throw new Error(`more than ${SEARCH_LIMIT} commits on ${isoDay(from)}`);
    const middle = from + Math.floor((to - from) / DAY / 2) * DAY;
    return [...(await collectCommits(search, login, from, middle, log)), ...(await collectCommits(search, login, middle + DAY, to, log))];
  }
  const rows = [];
  for (let page = 1; page <= Math.ceil(total / 100); page++) {
    const body = await search(query, 100, page);
    for (const item of body.items) rows.push({ sha: item.sha, repo: item.repository.full_name, fork: item.repository.fork, at: item.commit.author?.date ?? item.commit.committer?.date, parents: item.parents?.length ?? 1 });
  }
  if (rows.length !== total) log(`search returned ${rows.length} of ${total} commits for ${isoDay(from)}..${isoDay(to)}`);
  return rows;
}

export function uniqueCommits(rows) {
  const seen = new Map();
  for (const row of rows) if (!seen.has(row.sha)) seen.set(row.sha, row);
  return [...seen.values()];
}

export async function checkOrganisations(client) {
  const memberships = await client.request('/user/memberships/orgs?state=active&per_page=100');
  const blocked = [];
  for (const membership of memberships) {
    const org = membership.organization.login;
    try {
      await client.request(`/orgs/${org}/repos?per_page=1&type=all`);
    } catch (error) {
      if (error.status === 403 || error.status === 404) blocked.push(org);
      else throw error;
    }
  }
  if (blocked.length) throw new Error(`these organisations refuse the stats token (SSO or token policy): ${blocked.join(', ')}`);
  return memberships.map((membership) => membership.organization.login);
}

export async function searchCount(client, query) {
  return (await client.request(`/search/issues?q=${encodeURIComponent(query)}&per_page=1`, { search: true })).total_count;
}

export async function ownedRepos(client) {
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await client.request(`/user/repos?affiliation=owner&per_page=100&page=${page}`);
    repos.push(...batch.filter((repo) => !repo.fork).map((repo) => repo.full_name));
    if (batch.length < 100) return repos;
  }
}
