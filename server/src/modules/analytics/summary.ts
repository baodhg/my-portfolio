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

export function mountSummary(routes: Api, storeFor: StoreFor, cache: Cache | null): void {
  routes.get('/summary', async (c) => {
    const cached = cache ? await cache.match(c.req.raw) : undefined;
    if (cached) return cached;
    const body = publicSummary(await storeFor(c.env).summary());
    const response = Response.json(body, {
      headers: {
        'access-control-allow-origin': '*',
        'cache-control': `public, max-age=${SUMMARY_MAX_AGE_SECONDS}`,
      },
    });
    if (cache) await cache.put(c.req.raw, response.clone());
    return response;
  });
}
