import type { Api } from '../registry.ts';
import type { StoreFor } from './module.ts';
import type { Live } from './store.ts';
import { publicJsonHeaders, summaryCacheKey } from './summary.ts';

export const LIVE_MAX_AGE_SECONDS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROJECTS = new Set(['flow', 'qizhub', 'crm', 'netverse']);

const text = (value: unknown): string | null => (typeof value === 'string' ? value.slice(0, 40) : null);
const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

export function publicLive(live: Live): Live {
  return {
    countries: (live.countries ?? []).map((row) => ({ country: String(row.country).slice(0, 8), views: count(row.views) })),
    events: (live.events ?? []).slice(0, 20).map((event) => ({
      name: String(event.name),
      country: text(event.country),
      minutesAgo: count(event.minutesAgo),
      project: event.project && PROJECTS.has(event.project) ? event.project : null,
    })),
    visitors: count(live.visitors),
    you: live.you ? { number: count(live.you.number) } : null,
  };
}

export function mountLive(routes: Api, storeFor: StoreFor, cache: Cache | null): void {
  routes.get('/live', async (c) => {
    const visitor = c.req.query('visitor');
    if (visitor && UUID.test(visitor)) {
      const body = publicLive(await storeFor(c.env).live(visitor.toLowerCase()));
      const country = (c.req.raw as Request & { cf?: { country?: unknown } }).cf?.country;
      if (body.you) body.you = { ...body.you, country: typeof country === 'string' ? country : null };
      return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    }
    const key = summaryCacheKey(c.req.url);
    const cached = cache ? await cache.match(key) : undefined;
    if (cached) return new Response(await cached.text(), { headers: publicJsonHeaders(LIVE_MAX_AGE_SECONDS) });
    const body = JSON.stringify(publicLive(await storeFor(c.env).live(null)));
    if (cache) await cache.put(key, new Response(body, { headers: publicJsonHeaders(LIVE_MAX_AGE_SECONDS) }));
    return new Response(body, { headers: publicJsonHeaders(LIVE_MAX_AGE_SECONDS) });
  });
}
