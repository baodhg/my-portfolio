import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { analyticsModule } from '../src/modules/analytics/module.ts';
import { memoryStore } from '../src/modules/analytics/store.ts';

const ENV: Env = { ALLOWED_ORIGINS: 'https://baodhg.id.vn', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'test', ADMIN_USER_IDS: '' };
const SITE = 'https://baodhg.id.vn';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Version/18.1 Mobile Safari/604.1';

function setup() {
  const store = memoryStore();
  const app = createApp([analyticsModule(() => store)]);
  return { store, app };
}

function batch(events: unknown[] = [{ name: 'view', at: Date.now() }]) {
  return {
    visit: {
      id: crypto.randomUUID(),
      visitorId: crypto.randomUUID(),
      url: `${SITE}/?utm_source=zalo`,
      referrer: '',
      language: 'vi-VN',
      screen: '390x844',
    },
    events,
  };
}

function collect(app: ReturnType<typeof createApp>, body: unknown, origin = SITE) {
  return app.request(
    '/v1/analytics/collect',
    {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8', origin, 'cf-connecting-ip': '113.161.1.2', 'user-agent': IPHONE },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    },
    ENV,
  );
}

describe('POST /v1/analytics/collect', () => {
  it('stores the visit with the real address and every event', async () => {
    const { app, store } = setup();
    const sent = batch([
      { name: 'view', at: Date.now() },
      { name: 'link_click', at: Date.now(), props: { href: 'https://github.com/baodhg' } },
      { name: 'leave', at: Date.now(), props: { dwellMs: 30000 } },
    ]);
    const response = await collect(app, sent);
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(SITE);
    expect(store.visits).toHaveLength(1);
    expect(store.visits[0]).toMatchObject({ id: sent.visit.id, ip: '113.161.1.2', utm_source: 'zalo', device: 'mobile' });
    expect(store.events.map((event) => event.name)).toEqual(['view', 'link_click', 'leave']);
    expect(store.events[1]).toMatchObject({ visit_id: sent.visit.id, props: { href: 'https://github.com/baodhg' } });
  });

  it('accepts a later batch of the same visit without a second visit row', async () => {
    const { app, store } = setup();
    const first = batch();
    await collect(app, first);
    await collect(app, { ...first, events: [{ name: 'enter_room', at: Date.now() }] });
    expect(store.visits).toHaveLength(1);
    expect(store.events).toHaveLength(2);
  });

  it('rejects an event name outside the allowed list', async () => {
    const { app, store } = setup();
    const response = await collect(app, batch([{ name: 'drop_tables', at: Date.now() }]));
    expect(response.status).toBe(400);
    expect(store.visits).toHaveLength(0);
  });

  it('rejects a body that is not a batch', async () => {
    const { app } = setup();
    expect((await collect(app, 'not json')).status).toBe(400);
    expect((await collect(app, { ...batch(), visit: { ...batch().visit, id: 'nope' } })).status).toBe(400);
    expect((await collect(app, batch([]))).status).toBe(400);
  });

  it('refuses an oversized batch', async () => {
    const { app } = setup();
    const many = await collect(app, batch(Array.from({ length: 51 }, () => ({ name: 'view', at: Date.now() }))));
    expect(many.status).toBe(413);
    const padded = await collect(app, batch([{ name: 'view', at: Date.now(), props: { note: 'x'.repeat(20000) } }]));
    expect(padded.status).toBe(413);
  });

  it('refuses a page from another site', async () => {
    const { app, store } = setup();
    const response = await collect(app, batch(), 'https://evil.example');
    expect(response.status).toBe(403);
    expect(store.visits).toHaveLength(0);
  });

  it('accepts the local dev server only where the config allows localhost', async () => {
    const { app } = setup();
    expect((await collect(app, batch(), 'http://localhost:5173')).status).toBe(403);
    const devEnv = { ...ENV, ALLOWED_ORIGINS: 'https://baodhg.id.vn,http://localhost' };
    const response = await app.request(
      '/v1/analytics/collect',
      { method: 'POST', headers: { origin: 'http://localhost:5173', 'user-agent': IPHONE }, body: JSON.stringify(batch()) },
      devEnv,
    );
    expect(response.status).toBe(204);
  });

  it('keeps a visit whose landing URL is very long instead of losing it', async () => {
    const { app, store } = setup();
    const long = batch();
    long.visit.url = `${SITE}/?utm_source=ads&click=${'x'.repeat(4000)}`;
    const response = await collect(app, long);
    expect(response.status).toBe(204);
    expect(store.visits[0]?.utm_source).toBe('ads');
  });

  it('strips NUL characters that the database would refuse', async () => {
    const { app, store } = setup();
    const sent = batch([{ name: 'link_click', at: Date.now(), props: { href: 'https://a.example/\u0000x', 'k\u0000': 'v' } }]);
    sent.visit.language = 'vi\u0000VN';
    expect((await collect(app, sent)).status).toBe(204);
    expect(store.events[0]?.props).toEqual({ href: 'https://a.example/x', k: 'v' });
    expect(store.visits[0]?.language).toBe('viVN');
  });

  it('counts the size limit in bytes, not characters', async () => {
    const { app } = setup();
    const wide = batch([{ name: 'view', at: Date.now(), props: { note: '€'.repeat(6000) } }]);
    expect((await collect(app, wide)).status).toBe(413);
  });

  it('stops reading a streamed body once it passes the limit', async () => {
    const { app, store } = setup();
    const chunk = new TextEncoder().encode('x'.repeat(8192));
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        if (pulled > 100) controller.close();
        else controller.enqueue(chunk);
      },
    });
    const response = await app.request(
      '/v1/analytics/collect',
      { method: 'POST', headers: { origin: SITE, 'user-agent': IPHONE }, body, duplex: 'half' } as RequestInit,
      ENV,
    );
    expect(response.status).toBe(413);
    expect(pulled).toBeLessThan(10);
    expect(store.visits).toHaveLength(0);
  });

  it('slows down one address that sends too often', async () => {
    const store = memoryStore();
    const seen: string[] = [];
    const limiter = { limit: async ({ key }: { key: string }) => (seen.push(key), { success: seen.length <= 2 }) };
    const app = createApp([analyticsModule(() => store, { cache: null })]);
    const limitedEnv = { ...ENV, COLLECT_LIMIT: limiter } as Env;
    const send = () =>
      app.request(
        '/v1/analytics/collect',
        { method: 'POST', headers: { origin: SITE, 'cf-connecting-ip': '113.161.1.2', 'user-agent': IPHONE }, body: JSON.stringify(batch()) },
        limitedEnv,
      );
    expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(429);
    expect(seen).toEqual(['113.161.1.2', '113.161.1.2', '113.161.1.2']);
    expect(store.visits).toHaveLength(2);
  });

  it('keeps only flat props and replaces a far-off clock with the server time', async () => {
    const { app, store } = setup();
    const before = Date.now();
    await collect(app, batch([{ name: 'mode_change', at: 0, props: { mode: 'night', nested: { a: 1 }, list: [1] } }]));
    expect(store.events[0]?.props).toEqual({ mode: 'night' });
    expect(Date.parse(store.events[0]?.at ?? '')).toBeGreaterThanOrEqual(before);
  });
});
