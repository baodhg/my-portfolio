import { parseUserAgent } from './userAgent.ts';

export interface VisitPayload {
  id: string;
  visitorId: string;
  url: string;
  referrer: string;
  language: string;
  screen: string;
}

export interface VisitRow {
  id: string;
  visitor_id: string;
  ip: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  asn: number | null;
  as_org: string | null;
  colo: string | null;
  user_agent: string | null;
  browser: string;
  os: string;
  device: string;
  language: string | null;
  screen: string | null;
  referrer: string | null;
  referrer_host: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  zarsrc: string | null;
  landing_path: string | null;
  query: string | null;
  is_bot: boolean;
}

const LIMITS = { short: 200, userAgent: 512, long: 1024 } as const;

function clip(value: string | null | undefined, limit: number): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, limit) : null;
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function bareHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, '');
}

function outsideHost(referrer: URL | null, page: URL | null): string | null {
  if (!referrer) return null;
  const host = bareHost(referrer);
  if (!host || (page && host === bareHost(page))) return null;
  return host;
}

export function readVisit(request: Request, payload: VisitPayload): VisitRow {
  const cf = (request.cf ?? {}) as Partial<IncomingRequestCfProperties>;
  const userAgent = request.headers.get('user-agent') ?? '';
  const agent = parseUserAgent(userAgent);
  const page = parseUrl(payload.url);
  const referrer = parseUrl(payload.referrer);
  const tag = (name: string) => clip(page?.searchParams.get(name), LIMITS.short);
  return {
    id: payload.id,
    visitor_id: payload.visitorId,
    ip: clip(request.headers.get('cf-connecting-ip'), LIMITS.short),
    country: clip(cf.country, LIMITS.short),
    region: clip(cf.region, LIMITS.short),
    city: clip(cf.city, LIMITS.short),
    timezone: clip(cf.timezone, LIMITS.short),
    asn: typeof cf.asn === 'number' ? cf.asn : null,
    as_org: clip(cf.asOrganization, LIMITS.short),
    colo: clip(cf.colo, LIMITS.short),
    user_agent: clip(userAgent, LIMITS.userAgent),
    browser: agent.browser,
    os: agent.os,
    device: agent.device,
    language: clip(payload.language, LIMITS.short),
    screen: clip(payload.screen, LIMITS.short),
    referrer: clip(payload.referrer, LIMITS.long),
    referrer_host: outsideHost(referrer, page),
    utm_source: tag('utm_source'),
    utm_medium: tag('utm_medium'),
    utm_campaign: tag('utm_campaign'),
    utm_term: tag('utm_term'),
    utm_content: tag('utm_content'),
    zarsrc: tag('zarsrc'),
    landing_path: clip(page?.pathname, LIMITS.long),
    query: clip(page?.search.replace(/^\?/, ''), LIMITS.long),
    is_bot: agent.isBot,
  };
}
