import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { AddressGate, Env } from '../src/env.ts';
import { analyticsModule } from '../src/modules/analytics/module.ts';
import { admit, GATE_LIMIT, GATE_PERIOD_MS } from '../src/modules/analytics/gate.ts';
import { memoryStore } from '../src/modules/analytics/store.ts';

const SITE = 'https://baodhg.id.vn';
const ENV: Env = { ALLOWED_ORIGINS: SITE, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'test', ADMIN_USER_IDS: '' };
const batch = () => ({ visit: { id: crypto.randomUUID(), visitorId: crypto.randomUUID(), url: `${SITE}/`, referrer: '', language: 'vi-VN', screen: '390x844' }, events: [{ name: 'view', at: Date.now() }] });

describe('collect gate window', () => {
  it('lets the limit through, refuses the next, and opens again after the period', () => {
    let window = null;
    for (let i = 0; i < GATE_LIMIT; i++) {
      const result = admit(window, 1000);
      expect(result.allowed).toBe(true);
      window = result.window;
    }
    expect(admit(window, 1000 + GATE_PERIOD_MS - 1).allowed).toBe(false);
    expect(admit(window, 1000 + GATE_PERIOD_MS).allowed).toBe(true);
  });
});

describe('collect gate durable object', () => {
  it('counts exactly even when one address fires everything at once', async () => {
    const gate = (env as unknown as { COLLECT_GATE: AddressGate }).COLLECT_GATE;
    const results = await Promise.all(Array.from({ length: 70 }, () => gate.getByName('203.0.113.70').take()));
    expect(results.filter(Boolean)).toHaveLength(GATE_LIMIT);
    expect(await gate.getByName('198.51.100.1').take()).toBe(true);
  });
});

describe('collect with the gate', () => {
  const send = (gate: AddressGate, store = memoryStore()) =>
    createApp([analyticsModule(() => store, { cache: null })]).request(
      '/v1/analytics/collect',
      { method: 'POST', headers: { origin: SITE, 'cf-connecting-ip': '113.161.1.2' }, body: JSON.stringify(batch()) },
      { ...ENV, COLLECT_GATE: gate },
    );

  it('refuses before touching the database when the gate says no', async () => {
    const store = memoryStore();
    const response = await send({ getByName: () => ({ take: async () => false }) }, store);
    expect(response.status).toBe(429);
    expect(store.visits).toHaveLength(0);
  });

  it('refuses rather than lets everything through when the gate fails', async () => {
    const response = await send({ getByName: () => ({ take: async () => { throw new Error('overloaded'); } }) });
    expect(response.status).toBe(429);
  });

  it('keeps the visit when the gate says yes', async () => {
    const store = memoryStore();
    expect((await send({ getByName: () => ({ take: async () => true }) }, store)).status).toBe(204);
    expect(store.visits).toHaveLength(1);
  });
});
