import type { MiddlewareHandler } from 'hono';
import { verifyWithJwks } from 'hono/jwt';
import type { HonoJsonWebKey } from 'hono/utils/jwt/jws';
import type { Env } from '../env.ts';

export type AdminKeys = (bindings: Env) => HonoJsonWebKey[] | undefined;

const JWKS_CACHE_SECONDS = 600;

export function adminIds(list: string): string[] {
  return list
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

export function adminOnly(keysFor: AdminKeys = () => undefined): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    const header = c.req.header('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
    if (!token) return c.json({ error: 'unauthorized' }, 401);
    const auth = `${c.env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1`;
    const keys = keysFor(c.env);
    let subject: unknown;
    try {
      const payload = await verifyWithJwks(
        token,
        {
          ...(keys ? { keys } : { jwks_uri: `${auth}/.well-known/jwks.json` }),
          allowedAlgorithms: ['ES256', 'RS256'],
          verification: { iss: auth, aud: 'authenticated' },
        },
        { cf: { cacheTtl: JWKS_CACHE_SECONDS, cacheEverything: true } } as RequestInit,
      );
      subject = payload.sub;
    } catch {
      return c.json({ error: 'unauthorized' }, 401);
    }
    if (typeof subject !== 'string' || !adminIds(c.env.ADMIN_USER_IDS).includes(subject)) return c.json({ error: 'forbidden' }, 403);
    await next();
  };
}
