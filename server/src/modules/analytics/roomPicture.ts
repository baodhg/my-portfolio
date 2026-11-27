import { bearer, sameToken } from '../../auth/token.ts';
import type { Env } from '../../env.ts';
import type { PictureStore } from '../../supabase/pictures.ts';
import type { Api } from '../registry.ts';
import type { StoreFor } from './module.ts';

export const MAX_PICTURE_BYTES = 6 * 1024 * 1024;
export type PicturesFor = (bindings: Env) => PictureStore;

const PICTURE = /^room-(day|night)(-still)?\.webp$/;
const SOURCE = /^[a-z0-9-]{1,24}$/;
const GITHUB_PROXY = /github-camo/i;
const EDGE_SECONDS = 86_400;
const NO_STORE = 'no-cache, no-store, must-revalidate, max-age=0';

function isWebp(bytes: Uint8Array): boolean {
  const tag = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
  return bytes.byteLength >= 12 && tag(0) === 'RIFF' && tag(8) === 'WEBP';
}

export function viewSource(from: string | undefined, agent: string): string {
  if (from && SOURCE.test(from)) return from;
  return GITHUB_PROXY.test(agent) ? 'github' : 'embed';
}

async function inBackground(c: { readonly executionCtx: { waitUntil(promise: Promise<unknown>): void } }, work: Promise<unknown>): Promise<void> {
  let context: { waitUntil(promise: Promise<unknown>): void } | null = null;
  try {
    context = c.executionCtx;
  } catch {
    context = null;
  }
  if (context) context.waitUntil(work);
  else await work;
}

const edgeKey = (name: string) => new Request(`https://room-picture.internal/${name}`);

export function mountRoomPicture(routes: Api, storeFor: StoreFor, picturesFor: PicturesFor, cache: Cache | null): void {
  routes.put('/room/:file', async (c) => {
    const expected = c.env.STATS_INGEST_TOKEN;
    const given = bearer(c.req.header('authorization'));
    if (!expected || !given || !(await sameToken(given, expected))) return c.json({ error: 'unauthorized' }, 401);
    const name = c.req.param('file');
    if (!PICTURE.test(name)) return c.json({ error: 'unknown_picture' }, 404);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength > MAX_PICTURE_BYTES) return c.json({ error: 'too_large' }, 413);
    if (!isWebp(bytes)) return c.json({ error: 'not_webp' }, 400);
    await picturesFor(c.env).put(name, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    await cache?.delete(edgeKey(name));
    return c.body(null, 204);
  });

  routes.get('/room/:file', async (c) => {
    const name = c.req.param('file');
    if (!PICTURE.test(name)) return c.json({ error: 'unknown_picture' }, 404);
    if (c.req.method !== 'HEAD') {
      const agent = c.req.header('user-agent') ?? '';
      const cf = c.req.raw.cf as Partial<IncomingRequestCfProperties> | undefined;
      const recorded = storeFor(c.env)
        .recordProfileView({ page: viewSource(c.req.query('from'), agent), user_agent: agent.slice(0, 200), colo: typeof cf?.colo === 'string' ? cf.colo : null })
        .catch((error: unknown) => console.error(`profile view not recorded: ${error instanceof Error ? error.message : String(error)}`));
      await inBackground(c, recorded);
    }
    let bytes = (await (await cache?.match(edgeKey(name)))?.arrayBuffer()) ?? null;
    if (!bytes) {
      bytes = await picturesFor(c.env).get(name);
      if (!bytes) return c.json({ error: 'not_rendered_yet' }, 404, { 'cache-control': NO_STORE });
      await cache?.put(edgeKey(name), new Response(bytes.slice(0), { headers: { 'content-type': 'image/webp', 'cache-control': `public, max-age=${EDGE_SECONDS}` } }));
    }
    return new Response(bytes, {
      headers: { 'content-type': 'image/webp', 'cache-control': NO_STORE, expires: '0', pragma: 'no-cache', 'content-length': String(bytes.byteLength) },
    });
  });
}
