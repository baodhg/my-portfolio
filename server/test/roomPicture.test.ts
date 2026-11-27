import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { analyticsModule } from '../src/modules/analytics/module.ts';
import { MAX_PICTURE_BYTES } from '../src/modules/analytics/roomPicture.ts';
import { memoryStore } from '../src/modules/analytics/store.ts';
import { memoryPictures, supabasePictures } from '../src/supabase/pictures.ts';

const TOKEN = 'ingest-secret';
const ENV: Env = { ALLOWED_ORIGINS: 'https://baodhg.id.vn', SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SECRET_KEY: 'k', ADMIN_USER_IDS: '', STATS_INGEST_TOKEN: TOKEN };
const CAMO = 'github-camo (876de43e)';

function webp(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  bytes.set(new TextEncoder().encode('WEBP'), 8);
  return bytes;
}

function setup() {
  const store = memoryStore();
  const pictures = memoryPictures();
  const app = createApp([analyticsModule(() => store, { cache: null, pictures: () => pictures })]);
  const put = (file: string, body: Uint8Array, token = TOKEN) =>
    app.request(`/v1/analytics/room/${file}`, { method: 'PUT', body, headers: { authorization: `Bearer ${token}`, 'content-type': 'image/webp' } }, ENV);
  const get = (path: string, agent = CAMO, method = 'GET') => app.request(`/v1/analytics/room/${path}`, { method, headers: { 'user-agent': agent } }, ENV);
  return { store, pictures, put, get };
}

describe('PUT /v1/analytics/room/:file', () => {
  it('refuses an upload without the ingest token', async () => {
    const { put, pictures } = setup();
    expect((await put('room-night.webp', webp(), 'wrong')).status).toBe(401);
    expect(pictures.files.size).toBe(0);
  });

  it('only takes the four known picture names', async () => {
    const { put } = setup();
    expect((await put('evil.svg', webp())).status).toBe(404);
    expect((await put('room-noon.webp', webp())).status).toBe(404);
  });

  it('refuses bytes that are not a WebP image or are too large', async () => {
    const { put } = setup();
    expect((await put('room-night.webp', new TextEncoder().encode('<svg onload=alert(1)>'))).status).toBe(400);
    expect((await put('room-night.webp', webp(MAX_PICTURE_BYTES + 1))).status).toBe(413);
  });

  it('stores a WebP picture under its name', async () => {
    const { put, pictures } = setup();
    expect((await put('room-day-still.webp', webp(128))).status).toBe(204);
    expect(pictures.files.get('room-day-still.webp')?.byteLength).toBe(128);
  });
});

describe('GET /v1/analytics/room/:file', () => {
  it('serves the stored picture so that every page view fetches it again', async () => {
    const { put, get } = setup();
    await put('room-night.webp', webp(96));
    const response = await get('room-night.webp?from=github');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate, max-age=0');
    expect((await response.arrayBuffer()).byteLength).toBe(96);
  });

  it('counts one view per fetch under the page that embeds it', async () => {
    const { put, get, store } = setup();
    await put('room-night.webp', webp());
    await get('room-night.webp?from=github');
    await get('room-night.webp?from=linkedin', 'Mozilla/5.0 Chrome/142.0.0.0');
    expect(store.profileViews.map((row) => row.page)).toEqual(['github', 'linkedin']);
    expect(store.profileViews[0]).toMatchObject({ user_agent: CAMO });
  });

  it('names the page github for the GitHub image proxy and embed for anyone else without a source', async () => {
    const { put, get, store } = setup();
    await put('room-day.webp', webp());
    await get('room-day.webp');
    await get('room-day.webp', 'Mozilla/5.0 Chrome/142.0.0.0');
    await get('room-day.webp?from=Not A Source!', 'Mozilla/5.0 Chrome/142.0.0.0');
    expect(store.profileViews.map((row) => row.page)).toEqual(['github', 'embed', 'embed']);
  });

  it('does not count a HEAD request', async () => {
    const { put, get, store } = setup();
    await put('room-day.webp', webp());
    await get('room-day.webp?from=github', CAMO, 'HEAD');
    expect(store.profileViews).toHaveLength(0);
  });

  it('answers 404 for a picture that was never uploaded, and still counts the view', async () => {
    const { get, store } = setup();
    expect((await get('room-day.webp?from=github')).status).toBe(404);
    expect(store.profileViews).toHaveLength(1);
  });

  it('still serves the picture when the view cannot be recorded', async () => {
    const { put, get, store } = setup();
    await put('room-night.webp', webp());
    store.recordProfileView = async () => Promise.reject(new Error('database asleep'));
    expect((await get('room-night.webp?from=github')).status).toBe(200);
  });
});

describe('supabasePictures', () => {
  it('uploads with upsert and creates the bucket the first time', async () => {
    const calls: { url: string; method: string; body: unknown }[] = [];
    let bucket = false;
    const fetcher: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body });
      if (url.endsWith('/storage/v1/bucket')) {
        bucket = true;
        return new Response('{}', { status: 200 });
      }
      if (!bucket) return new Response(JSON.stringify({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }), { status: 400 });
      return new Response('{}', { status: 200 });
    };
    await supabasePictures({ url: 'https://demo.supabase.co', key: 'k' }, fetcher).put('room-night.webp', webp().buffer as ArrayBuffer);
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'POST https://demo.supabase.co/storage/v1/object/room/room-night.webp',
      'POST https://demo.supabase.co/storage/v1/bucket',
      'POST https://demo.supabase.co/storage/v1/object/room/room-night.webp',
    ]);
  });

  it('reads a picture back and gives null when it is missing', async () => {
    const fetcher: typeof fetch = async (input) =>
      String(input).endsWith('room-day.webp') ? new Response(webp(40), { status: 200 }) : new Response('{"error":"not_found"}', { status: 400 });
    const pictures = supabasePictures({ url: 'https://demo.supabase.co', key: 'k' }, fetcher);
    expect((await pictures.get('room-day.webp'))?.byteLength).toBe(40);
    expect(await pictures.get('room-night.webp')).toBeNull();
  });
});

describe('GET /v1/analytics/room/:file on the edge', () => {
  it('answers with the picture without waiting for the view to be written', async () => {
    const store = memoryStore();
    const pictures = memoryPictures();
    await pictures.put('room-night.webp', webp(32).buffer as ArrayBuffer);
    let release: () => void = () => {};
    store.recordProfileView = () => new Promise<void>((done) => (release = done));
    const pending: Promise<unknown>[] = [];
    const context = { waitUntil: (promise: Promise<unknown>) => pending.push(promise), passThroughOnException: () => {}, props: {} } as unknown as ExecutionContext;
    const app = createApp([analyticsModule(() => store, { cache: null, pictures: () => pictures })]);
    const response = await app.request('/v1/analytics/room/room-night.webp?from=github', { headers: { 'user-agent': CAMO } }, ENV, context);
    expect(response.status).toBe(200);
    expect(pending).toHaveLength(1);
    release();
    await Promise.all(pending);
  });
});
