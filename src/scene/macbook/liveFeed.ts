import type { LiveFeed } from './apps.ts';

const LIVE_PATH = '/v1/analytics/live';
const TIMEOUT_MS = 6000;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseLiveFeed(value: unknown): LiveFeed | null {
  if (!isObject(value) || !Array.isArray(value.countries) || !Array.isArray(value.events) || typeof value.visitors !== 'number') return null;
  const countries = value.countries.filter((row): row is { country: string; views: number } => isObject(row) && typeof row.country === 'string' && typeof row.views === 'number');
  const events = value.events
    .filter(isObject)
    .map((event) => ({ name: String(event.name), country: typeof event.country === 'string' ? event.country : null, minutesAgo: typeof event.minutesAgo === 'number' ? event.minutesAgo : 0, project: typeof event.project === 'string' ? event.project : null }));
  const you = isObject(value.you) && typeof value.you.number === 'number' ? { number: value.you.number, country: typeof value.you.country === 'string' ? value.you.country : null } : null;
  return { countries, events, visitors: value.visitors, you };
}

export function liveUrl(endpoint: string | null, visitor: string | null): string | null {
  if (!endpoint) return null;
  const url = `${endpoint.replace(/\/+$/, '')}${LIVE_PATH}`;
  return visitor ? `${url}?visitor=${encodeURIComponent(visitor)}` : url;
}

export async function loadLiveFeed(url: string | null, fetcher: typeof fetch = fetch): Promise<LiveFeed | null> {
  if (!url) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(url, { signal: controller.signal, credentials: 'omit' });
    if (!response.ok) {
      console.warn(`Live feed unavailable: HTTP ${response.status}`);
      return null;
    }
    const feed = parseLiveFeed(await response.json());
    if (!feed) console.warn('Live feed unavailable: unexpected shape');
    return feed;
  } catch (error) {
    console.warn(`Live feed unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function retryFeed(load: () => Promise<LiveFeed | null>, attempts: number, pauseMs: number): () => Promise<LiveFeed | null> {
  let found: Promise<LiveFeed | null> | null = null;
  return () => {
    found ??= (async () => {
      for (let attempt = 0; attempt < attempts; attempt++) {
        const feed = await load();
        if (feed) return feed;
        if (pauseMs > 0) await new Promise((done) => setTimeout(done, pauseMs));
      }
      found = null;
      return null;
    })();
    return found;
  };
}
