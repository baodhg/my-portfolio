import type { AddressGate } from '../../env.ts';
import { isAllowedOrigin } from '../../http/origin.ts';
import type { Api } from '../registry.ts';
import { MAX_BODY_BYTES, parseBatch } from './batch.ts';
import type { StoreFor } from './module.ts';
import { readVisit } from './visit.ts';

export async function readLimitedText(request: Request, maxBytes: number): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function gateAllows(gate: AddressGate, address: string): Promise<boolean> {
  try {
    return await gate.getByName(address).take();
  } catch {
    return false;
  }
}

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
    const address = c.req.header('cf-connecting-ip') ?? 'unknown';
    const sharedAllows = c.env.COLLECT_LIMIT ? (await c.env.COLLECT_LIMIT.limit({ key: address })).success : true;
    if (!sharedAllows) return c.json({ error: 'too_many_requests' }, 429);
    if (c.env.COLLECT_GATE && !(await gateAllows(c.env.COLLECT_GATE, address))) return c.json({ error: 'too_many_requests' }, 429);
    const body = await readLimitedText(c.req.raw, MAX_BODY_BYTES);
    if (body === null) return c.json({ error: 'too_large' }, 413);
    const result = parseBatch(body, Date.now());
    if (!result.ok) return c.json({ error: result.reason }, result.reason === 'too_large' ? 413 : 400);
    const { visit, events } = result.batch;
    const store = storeFor(c.env);
    await store.saveVisit(readVisit(c.req.raw, visit));
    await store.saveEvents(events.map((event) => ({ visit_id: visit.id, ...event })));
    return c.body(null, 204);
  });
}
