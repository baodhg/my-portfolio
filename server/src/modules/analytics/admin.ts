import { cors } from 'hono/cors';
import { adminOnly, type AdminKeys } from '../../auth/admin.ts';
import { isAllowedOrigin } from '../../http/origin.ts';
import type { Api } from '../registry.ts';
import { UUID_PATTERN } from './batch.ts';
import type { StoreFor } from './module.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANGE_DAYS = 30;
const MAX_RANGE_DAYS = 366;
const DEFAULT_PAGE = 50;
const MAX_PAGE = 200;

export type Range = { from: string; to: string };

export function readRange(from: string | undefined, to: string | undefined, now: number): Range | null {
  const end = to === undefined ? now : Date.parse(to);
  const start = from === undefined ? end - DEFAULT_RANGE_DAYS * DAY_MS : Date.parse(from);
  if (Number.isNaN(start) || Number.isNaN(end) || start >= end || end - start > MAX_RANGE_DAYS * DAY_MS) return null;
  return { from: new Date(start).toISOString(), to: new Date(end).toISOString() };
}

function pageSize(value: string | undefined): number | null {
  if (value === undefined) return DEFAULT_PAGE;
  const size = Number(value);
  return Number.isInteger(size) && size >= 1 && size <= MAX_PAGE ? size : null;
}

export function mountAdmin(routes: Api, storeFor: StoreFor, keysFor?: AdminKeys): void {
  routes.use(
    '/admin/*',
    cors({
      origin: (origin, c) => (isAllowedOrigin(origin, c.env.ALLOWED_ORIGINS) ? origin : null),
      allowMethods: ['GET'],
      allowHeaders: ['authorization', 'content-type'],
      maxAge: 600,
    }),
  );
  routes.use('/admin/*', adminOnly(keysFor));

  routes.get('/admin/visits', async (c) => {
    const limit = pageSize(c.req.query('limit'));
    const before = c.req.query('before');
    if (limit === null || (before !== undefined && Number.isNaN(Date.parse(before)))) return c.json({ error: 'invalid_query' }, 400);
    const visits = await storeFor(c.env).listVisits({ before: before && new Date(before).toISOString(), limit });
    const next = visits.length === limit ? (visits.at(-1)?.started_at ?? null) : null;
    return c.json({ visits, next });
  });

  routes.get('/admin/visits/:id/events', async (c) => {
    const id = c.req.param('id');
    if (!UUID_PATTERN.test(id)) return c.json({ error: 'invalid_id' }, 400);
    return c.json({ events: await storeFor(c.env).visitEvents(id) });
  });

  routes.get('/admin/stats', async (c) => {
    const range = readRange(c.req.query('from'), c.req.query('to'), Date.now());
    if (!range) return c.json({ error: 'invalid_range' }, 400);
    return c.json(await storeFor(c.env).stats(range.from, range.to));
  });
}
