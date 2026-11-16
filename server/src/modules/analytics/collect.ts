import { isAllowedOrigin } from '../../http/origin.ts';
import type { Api } from '../registry.ts';
import { MAX_BODY_BYTES, parseBatch } from './batch.ts';
import type { StoreFor } from './module.ts';
import { readVisit } from './visit.ts';

export function mountCollect(routes: Api, storeFor: StoreFor): void {
  routes.options('/collect', (c) => {
    const origin = c.req.header('origin') ?? '';
    if (!isAllowedOrigin(origin, c.env.ALLOWED_ORIGINS)) return c.body(null, 403);
    c.header('access-control-allow-origin', origin);
    c.header('access-control-allow-methods', 'POST');
    c.header('access-control-allow-headers', 'content-type');
    c.header('vary', 'origin');
    return c.body(null, 204);
  });

  routes.post('/collect', async (c) => {
    const origin = c.req.header('origin') ?? '';
    if (!isAllowedOrigin(origin, c.env.ALLOWED_ORIGINS)) return c.json({ error: 'forbidden_origin' }, 403);
    c.header('access-control-allow-origin', origin);
    c.header('vary', 'origin');
    if (Number(c.req.header('content-length') ?? 0) > MAX_BODY_BYTES) return c.json({ error: 'too_large' }, 413);
    const result = parseBatch(await c.req.text(), Date.now());
    if (!result.ok) return c.json({ error: result.reason }, result.reason === 'too_large' ? 413 : 400);
    const { visit, events } = result.batch;
    const store = storeFor(c.env);
    await store.saveVisit(readVisit(c.req.raw, visit));
    await store.saveEvents(events.map((event) => ({ visit_id: visit.id, ...event })));
    return c.body(null, 204);
  });
}
