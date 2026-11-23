import type { Api } from '../registry.ts';
import type { StoreFor } from './module.ts';
import type { Summary } from './store.ts';

export const SUMMARY_MAX_AGE_SECONDS = 300;

export function publicSummary(summary: Summary): Summary {
  return {
    views: Number(summary.views) || 0,
    visitors: Number(summary.visitors) || 0,
    since: typeof summary.since === 'string' ? summary.since : null,
    countries: (summary.countries ?? []).map(({ country, views }) => ({ country: String(country), views: Number(views) || 0 })),
  };
}

export function summaryCacheKey(requestUrl: string): Request {
  const url = new URL(requestUrl);
  return new Request(`${url.origin}${url.pathname}`, { method: 'GET' });
}

export function publicJsonHeaders(maxAgeSeconds: number): HeadersInit {
  return {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'cache-control': `public, max-age=${maxAgeSeconds}`,
  };
}

export function mountSummary(routes: Api, storeFor: StoreFor, cache: Cache | null): void {
  routes.get('/summary', async (c) => {
    const key = summaryCacheKey(c.req.url);
    const cached = cache ? await cache.match(key) : undefined;
    if (cached) return new Response(await cached.text(), { headers: publicJsonHeaders(SUMMARY_MAX_AGE_SECONDS) });
    const body = JSON.stringify(publicSummary(await storeFor(c.env).summary()));
    if (cache) await cache.put(key, new Response(body, { headers: publicJsonHeaders(SUMMARY_MAX_AGE_SECONDS) }));
    return new Response(body, { headers: publicJsonHeaders(SUMMARY_MAX_AGE_SECONDS) });
  });
}
