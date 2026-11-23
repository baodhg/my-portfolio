export const PRODUCTION_API = 'https://api.baodhg.id.vn';
const COLLECT_PATH = '/v1/analytics/collect';
export const VISITOR_KEY = 'baodhg.visitor';
export const OPT_OUT_KEY = 'baodhg.notrack';
const MAX_BATCH = 50;
const FLUSH_EVERY_MS = 10_000;
const LABEL_LIMIT = 80;
const URL_LIMIT = 2048;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export type EventName = 'view' | 'enter_room' | 'mode_change' | 'project_open' | 'link_click' | 'leave';
export type EventProps = Record<string, string | number | boolean>;

interface QueuedEvent {
  name: EventName;
  at: number;
  props?: EventProps;
}

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface TelemetryEnvironment {
  endpoint: string | null;
  pageUrl: string;
  referrer: string;
  language: string;
  screen: string;
  storage: KeyValueStore | null;
  send(url: string, body: string): void;
  now(): number;
  randomId(): string;
}

export interface Telemetry {
  readonly enabled: boolean;
  track(name: EventName, props?: EventProps): void;
  flush(): void;
  visible(isVisible: boolean): void;
  leave(props?: EventProps): void;
}

export function apiEndpoint(options: { configured: string | undefined; production: boolean; hostname: string }): string | null {
  if (options.configured) return options.configured.replace(/\/+$/, '');
  if (!options.production || LOCAL_HOSTS.has(options.hostname)) return null;
  return PRODUCTION_API;
}

function bareHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

export function outboundLink(href: string, pageHost: string): string | null {
  let url: URL;
  try {
    url = new URL(href, `https://${pageHost}/`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  return bareHost(url.host) === bareHost(pageHost) ? null : url.href;
}

export function epochNow(): number {
  return performance.timeOrigin + performance.now();
}

export function randomUuid(source: Pick<Crypto, 'getRandomValues'> & { randomUUID?: () => string }): string {
  if (typeof source.randomUUID === 'function') return source.randomUUID();
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const DISABLED: Telemetry = { enabled: false, track() {}, flush() {}, visible() {}, leave() {} };

export function guarded(start: () => Telemetry): Telemetry {
  try {
    return start();
  } catch {
    return DISABLED;
  }
}

function safely<T>(work: () => T, fallback: T): T {
  try {
    return work();
  } catch {
    return fallback;
  }
}

function optedOut(pageUrl: string, storage: KeyValueStore | null): boolean {
  const flag = safely(() => new URL(pageUrl).searchParams.get('notrack'), null);
  if (flag !== null) {
    safely(() => (flag === '0' ? storage?.removeItem(OPT_OUT_KEY) : storage?.setItem(OPT_OUT_KEY, '1')), undefined);
    return flag !== '0';
  }
  return safely(() => storage?.getItem(OPT_OUT_KEY) === '1', false);
}

function visitorIdOf(environment: TelemetryEnvironment): string {
  const known = safely(() => environment.storage?.getItem(VISITOR_KEY) ?? null, null);
  if (known && UUID.test(known)) return known;
  const fresh = environment.randomId();
  safely(() => environment.storage?.setItem(VISITOR_KEY, fresh), undefined);
  return fresh;
}

export function createTelemetry(environment: TelemetryEnvironment): Telemetry {
  const enabled = environment.endpoint !== null && !optedOut(environment.pageUrl, environment.storage);
  const visit = {
    id: environment.randomId(),
    visitorId: enabled ? visitorIdOf(environment) : '',
    url: environment.pageUrl.slice(0, URL_LIMIT),
    referrer: environment.referrer.slice(0, URL_LIMIT),
    language: environment.language,
    screen: environment.screen,
  };
  const queue: QueuedEvent[] = [];
  let shownSince: number | null = environment.now();
  let shownMs = 0;
  let left = false;

  const track = (name: EventName, props?: EventProps) => {
    if (!enabled) return;
    if (name !== 'leave') left = false;
    queue.push(props ? { name, at: environment.now(), props } : { name, at: environment.now() });
  };

  const flush = () => {
    if (!enabled || queue.length === 0) return;
    const url = `${environment.endpoint}${COLLECT_PATH}`;
    while (queue.length > 0) {
      const events = queue.splice(0, MAX_BATCH);
      safely(() => environment.send(url, JSON.stringify({ visit, events })), undefined);
    }
  };

  const dwellMs = () => shownMs + (shownSince === null ? 0 : environment.now() - shownSince);

  track('view', { path: safely(() => new URL(environment.pageUrl).pathname, '/') });

  return {
    enabled,
    track,
    flush,
    visible(isVisible) {
      if (isVisible && shownSince === null) {
        shownSince = environment.now();
        left = false;
      }
      if (!isVisible && shownSince !== null) {
        shownMs += environment.now() - shownSince;
        shownSince = null;
      }
    },
    leave(props = {}) {
      if (!left) {
        track('leave', { dwellMs: Math.round(dwellMs()), ...props });
        left = true;
      }
      flush();
    },
  };
}

function beacon(url: string, body: string): void {
  const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
  if (safely(() => navigator.sendBeacon?.(url, blob) === true, false)) return;
  void fetch(url, { method: 'POST', body, keepalive: true, headers: { 'content-type': 'text/plain;charset=UTF-8' } }).catch(() => undefined);
}

function browserStorage(): KeyValueStore | null {
  return safely(() => window.localStorage, null);
}

export function startTelemetry(endpoint: string | null, extra: () => EventProps = () => ({})): Telemetry {
  return guarded(() => listen(endpoint, extra));
}

function listen(endpoint: string | null, extra: () => EventProps): Telemetry {
  const telemetry = createTelemetry({
    endpoint,
    pageUrl: window.location.href,
    referrer: document.referrer,
    language: navigator.language,
    screen: `${window.screen.width}x${window.screen.height}`,
    storage: browserStorage(),
    send: beacon,
    now: epochNow,
    randomId: () => randomUuid(crypto),
  });
  if (!telemetry.enabled) return telemetry;
  telemetry.visible(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', () => {
    telemetry.visible(document.visibilityState === 'visible');
    if (document.visibilityState === 'hidden') telemetry.leave(extra());
  });
  window.addEventListener('pagehide', () => telemetry.leave(extra()));
  window.setInterval(() => telemetry.flush(), FLUSH_EVERY_MS);
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      const href = link ? outboundLink(link.getAttribute('href') ?? '', window.location.host) : null;
      if (!link || !href) return;
      telemetry.track('link_click', { href, label: (link.textContent ?? '').trim().slice(0, LABEL_LIMIT) });
      telemetry.flush();
    },
    { capture: true },
  );
  return telemetry;
}
