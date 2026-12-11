import { cors } from 'hono/cors';
import { adminOnly, type AdminKeys } from '../../auth/admin.ts';
import type { Env } from '../../env.ts';
import { isAllowedOrigin } from '../../http/origin.ts';
import { UUID_PATTERN } from '../analytics/batch.ts';
import type { Api } from '../registry.ts';
import type { AchievementInput, FlowStore } from './store.ts';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PROJECT = /^[a-z0-9-]{1,40}$/;
const LIST_LIMIT = 200;

type Parsed = { ok: true; value: Partial<AchievementInput> } | { ok: false };

function optionalText(value: unknown, max: number): string | null | undefined | false {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > max) return false;
  return value.trim() || null;
}

export function readAchievement(body: unknown, partial: boolean): Parsed {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false };
  const input = body as Record<string, unknown>;
  const out: Partial<AchievementInput> = {};
  if (input.happenedOn !== undefined || !partial) {
    if (typeof input.happenedOn !== 'string' || !DATE.test(input.happenedOn) || Number.isNaN(Date.parse(input.happenedOn))) return { ok: false };
    out.happened_on = input.happenedOn;
  }
  if (input.project !== undefined || !partial) {
    if (typeof input.project !== 'string' || !PROJECT.test(input.project)) return { ok: false };
    out.project = input.project;
  }
  if (input.title !== undefined || !partial) {
    if (typeof input.title !== 'string' || !input.title.trim() || input.title.length > 160) return { ok: false };
    out.title = input.title.trim();
  }
  for (const [key, column, max] of [['metric', 'metric', 60], ['unit', 'unit', 16]] as const) {
    const text = optionalText(input[key], max);
    if (text === false) return { ok: false };
    if (text !== undefined) out[column] = text;
  }
  if (input.value !== undefined) {
    if (input.value !== null && (typeof input.value !== 'number' || !Number.isFinite(input.value))) return { ok: false };
    out.value = input.value as number | null;
  }
  if (input.link !== undefined) {
    if (input.link !== null && (typeof input.link !== 'string' || !input.link.startsWith('https://') || input.link.length > 512)) return { ok: false };
    out.link = input.link as string | null;
  }
  if (!partial) for (const key of ['metric', 'value', 'unit', 'link'] as const) out[key] ??= null;
  if (partial && Object.keys(out).length === 0) return { ok: false };
  return { ok: true, value: out };
}

async function bodyOf(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function mountFlowAdmin(routes: Api, storeFor: (bindings: Env) => FlowStore, keysFor?: AdminKeys): void {
  routes.use('/admin/*', cors({ origin: (origin, c) => (isAllowedOrigin(origin, c.env.ALLOWED_ORIGINS) ? origin : null), allowMethods: ['GET', 'POST', 'PATCH', 'DELETE'], allowHeaders: ['authorization', 'content-type'], maxAge: 600 }));
  routes.use('/admin/*', adminOnly(keysFor));

  routes.get('/admin/achievements', async (c) => c.json({ achievements: await storeFor(c.env).listAchievements(LIST_LIMIT) }));

  routes.post('/admin/achievements', async (c) => {
    const parsed = readAchievement(await bodyOf(c.req.raw), false);
    if (!parsed.ok) return c.json({ error: 'invalid_achievement' }, 400);
    return c.json({ achievement: await storeFor(c.env).addAchievement(parsed.value as AchievementInput) }, 201);
  });

  routes.patch('/admin/achievements/:id', async (c) => {
    const id = c.req.param('id');
    const parsed = readAchievement(await bodyOf(c.req.raw), true);
    if (!UUID_PATTERN.test(id) || !parsed.ok) return c.json({ error: 'invalid_achievement' }, 400);
    const achievement = await storeFor(c.env).updateAchievement(id, parsed.value);
    return achievement ? c.json({ achievement }) : c.json({ error: 'not_found' }, 404);
  });

  routes.delete('/admin/achievements/:id', async (c) => {
    const id = c.req.param('id');
    if (!UUID_PATTERN.test(id)) return c.json({ error: 'invalid_achievement' }, 400);
    return (await storeFor(c.env).removeAchievement(id)) ? c.body(null, 204) : c.json({ error: 'not_found' }, 404);
  });
}
