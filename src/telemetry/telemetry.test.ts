import assert from 'node:assert/strict';
import { test } from 'node:test';

import { apiEndpoint, createTelemetry, epochNow, guarded, outboundLink, randomUuid, type TelemetryEnvironment } from './telemetry.ts';

type Sent = { url: string; batch: { visit: Record<string, string>; events: { name: string; at: number; props?: Record<string, unknown> }[] } };

function memoryStorage(seed: Record<string, string> = {}) {
  const values = new Map(Object.entries(seed));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

function harness(overrides: Partial<TelemetryEnvironment> = {}) {
  const sent: Sent[] = [];
  let clock = 1_000_000;
  const storage = memoryStorage();
  const environment: TelemetryEnvironment = {
    endpoint: 'https://api.baodhg.id.vn',
    pageUrl: 'https://baodhg.id.vn/?zarsrc=30&utm_source=zalo&utm_medium=zalo&utm_campaign=zalo',
    referrer: 'https://zalo.me/',
    language: 'vi-VN',
    screen: '390x844',
    storage,
    send: (url, body) => void sent.push({ url, batch: JSON.parse(body) }),
    now: () => clock,
    randomId: () => crypto.randomUUID(),
    ...overrides,
  };
  const telemetry = createTelemetry(environment);
  return { telemetry, sent, storage: overrides.storage ?? storage, advance: (ms: number) => (clock += ms) };
}

test('the first batch carries the landing URL with its utm and zalo tags', () => {
  const { telemetry, sent } = harness();
  telemetry.flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.url, 'https://api.baodhg.id.vn/v1/analytics/collect');
  assert.equal(sent[0]?.batch.visit.url, 'https://baodhg.id.vn/?zarsrc=30&utm_source=zalo&utm_medium=zalo&utm_campaign=zalo');
  assert.equal(sent[0]?.batch.visit.referrer, 'https://zalo.me/');
  assert.deepEqual(sent[0]?.batch.events.map((event) => event.name), ['view']);
});

test('every batch of one page load shares a visit id, and the visitor id survives a reload', () => {
  const storage = memoryStorage();
  const first = harness({ storage });
  first.telemetry.flush();
  first.telemetry.track('enter_room');
  first.telemetry.flush();
  assert.equal(first.sent[0]?.batch.visit.id, first.sent[1]?.batch.visit.id);
  const second = harness({ storage });
  second.telemetry.flush();
  assert.equal(second.sent[0]?.batch.visit.visitorId, first.sent[0]?.batch.visit.visitorId);
  assert.notEqual(second.sent[0]?.batch.visit.id, first.sent[0]?.batch.visit.id);
});

test('nothing is sent when the queue is empty', () => {
  const { telemetry, sent } = harness();
  telemetry.flush();
  telemetry.flush();
  assert.equal(sent.length, 1);
});

test('a long queue is split into batches of at most 50 events', () => {
  const { telemetry, sent } = harness();
  for (let i = 0; i < 120; i++) telemetry.track('mode_change', { mode: i % 2 ? 'night' : 'day' });
  telemetry.flush();
  assert.deepEqual(sent.map((item) => item.batch.events.length), [50, 50, 21]);
});

test('time on the page only counts while the tab is visible', () => {
  const { telemetry, sent, advance } = harness();
  advance(30_000);
  telemetry.visible(false);
  advance(60_000);
  telemetry.visible(true);
  advance(5_000);
  telemetry.leave({ entered: true });
  const leave = sent.flatMap((item) => item.batch.events).find((event) => event.name === 'leave');
  assert.deepEqual(leave?.props, { dwellMs: 35_000, entered: true });
});

test('leaving twice in a row reports one leave', () => {
  const { telemetry, sent } = harness();
  telemetry.leave();
  telemetry.leave();
  assert.equal(sent.flatMap((item) => item.batch.events).filter((event) => event.name === 'leave').length, 1);
});

test('coming back to the tab and leaving again reports the longer stay', () => {
  const { telemetry, sent, advance } = harness();
  advance(10_000);
  telemetry.visible(false);
  telemetry.leave();
  advance(50_000);
  telemetry.visible(true);
  advance(5_000);
  telemetry.visible(false);
  telemetry.leave();
  const stays = sent.flatMap((item) => item.batch.events).filter((event) => event.name === 'leave').map((event) => event.props?.dwellMs);
  assert.deepEqual(stays, [10_000, 15_000]);
});

test('?notrack turns tracking off on this browser until ?notrack=0', () => {
  const storage = memoryStorage();
  const off = harness({ storage, pageUrl: 'https://baodhg.id.vn/?notrack' });
  off.telemetry.track('enter_room');
  off.telemetry.flush();
  assert.equal(off.telemetry.enabled, false);
  assert.equal(off.sent.length, 0);
  const later = harness({ storage, pageUrl: 'https://baodhg.id.vn/' });
  later.telemetry.flush();
  assert.equal(later.sent.length, 0);
  const back = harness({ storage, pageUrl: 'https://baodhg.id.vn/?notrack=0' });
  back.telemetry.flush();
  assert.equal(back.telemetry.enabled, true);
  assert.equal(back.sent.length, 1);
});

test('without an endpoint nothing is ever sent', () => {
  const { telemetry, sent } = harness({ endpoint: null });
  telemetry.track('enter_room');
  telemetry.flush();
  telemetry.leave();
  assert.equal(sent.length, 0);
});

test('a page without storage still tracks with a visitor id for this load', () => {
  const { telemetry, sent } = harness({ storage: null });
  telemetry.flush();
  assert.match(sent[0]?.batch.visit.visitorId ?? '', /^[0-9a-f-]{36}$/);
});

test('a broken send does not break the page', () => {
  const { telemetry } = harness({
    send: () => {
      throw new Error('offline');
    },
  });
  assert.doesNotThrow(() => telemetry.flush());
});

test('only links that leave the site count as outbound', () => {
  assert.equal(outboundLink('https://github.com/baodhg', 'baodhg.id.vn'), 'https://github.com/baodhg');
  assert.equal(outboundLink('https://www.baodhg.id.vn/library.html', 'baodhg.id.vn'), null);
  assert.equal(outboundLink('/library.html', 'baodhg.id.vn'), null);
  assert.equal(outboundLink('mailto:me@example.com', 'baodhg.id.vn'), null);
  assert.equal(outboundLink('#top', 'baodhg.id.vn'), null);
});

test('production sends to the API, local builds stay quiet unless told otherwise', () => {
  assert.equal(apiEndpoint({ configured: undefined, production: true, hostname: 'baodhg.id.vn' }), 'https://api.baodhg.id.vn');
  assert.equal(apiEndpoint({ configured: undefined, production: true, hostname: 'localhost' }), null);
  assert.equal(apiEndpoint({ configured: undefined, production: false, hostname: 'localhost' }), null);
  assert.equal(apiEndpoint({ configured: 'http://localhost:8787/', production: false, hostname: 'localhost' }), 'http://localhost:8787');
});

test('event times are wall-clock milliseconds the server can accept', () => {
  assert.ok(Math.abs(epochNow() - Date.now()) < 1000);
});

test('ids are valid v4 UUIDs even where crypto.randomUUID is missing', () => {
  const pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const fallback = randomUuid({ getRandomValues: (bytes) => globalThis.crypto.getRandomValues(bytes) });
  assert.match(fallback, pattern);
  assert.notEqual(fallback, randomUuid({ getRandomValues: (bytes) => globalThis.crypto.getRandomValues(bytes) }));
  assert.match(randomUuid(globalThis.crypto), pattern);
});

test('a very long landing URL is cut so the visit is not refused', () => {
  const { telemetry, sent } = harness({ pageUrl: `https://baodhg.id.vn/?utm_source=ads&click=${'x'.repeat(5000)}` });
  telemetry.flush();
  assert.equal(sent[0]?.batch.visit.url?.length, 2048);
});

test('a telemetry that fails to start leaves the page running with tracking off', () => {
  const quiet = guarded(() => {
    throw new TypeError('crypto.randomUUID is not a function');
  });
  assert.equal(quiet.enabled, false);
  assert.doesNotThrow(() => {
    quiet.track('enter_room');
    quiet.flush();
    quiet.visible(false);
    quiet.leave();
  });
});
