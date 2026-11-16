import type { VisitRow } from './visit.ts';

export type EventProps = Record<string, string | number | boolean>;

export interface EventRow {
  visit_id: string;
  name: string;
  at: string;
  props: EventProps;
}

export type StoredVisit = VisitRow & { started_at: string };

export interface Summary {
  views: number;
  visitors: number;
  since: string | null;
  countries: { country: string; views: number }[];
}

export interface Stats {
  days: { day: string; views: number; visitors: number }[];
  sources: { source: string; views: number }[];
  links: { href: string; clicks: number }[];
  countries: { country: string; views: number }[];
  projects: { project: string; opens: number }[];
  events: { name: string; count: number }[];
}

export interface ProfileCard {
  profileViews: number;
  profileViewsToday: number;
  portfolioViews: number;
  visitors: number;
  fromGithub: number;
  countries: number;
}

export interface ProfileViewRow {
  page: string;
  user_agent: string | null;
  colo: string | null;
}

export interface VisitPage {
  before?: string | undefined;
  limit: number;
}

export interface AnalyticsStore {
  saveVisit(row: VisitRow): Promise<void>;
  saveEvents(rows: readonly EventRow[]): Promise<void>;
  summary(): Promise<Summary>;
  listVisits(page: VisitPage): Promise<StoredVisit[]>;
  visitEvents(visitId: string): Promise<EventRow[]>;
  stats(from: string, to: string): Promise<Stats>;
  ping(): Promise<void>;
  recordProfileView(row: ProfileViewRow): Promise<void>;
  profileCard(): Promise<ProfileCard>;
}

export interface MemoryStore extends AnalyticsStore {
  visits: StoredVisit[];
  events: EventRow[];
  profileViews: ProfileViewRow[];
}

export const EMPTY_SUMMARY: Summary = { views: 0, visitors: 0, since: null, countries: [] };
export const EMPTY_STATS: Stats = { days: [], sources: [], links: [], countries: [], projects: [], events: [] };
export const EMPTY_PROFILE_CARD: ProfileCard = { profileViews: 0, profileViewsToday: 0, portfolioViews: 0, visitors: 0, fromGithub: 0, countries: 0 };

export function memoryStore(fixtures: { summary?: Summary; stats?: Stats; profileCard?: ProfileCard | undefined } = {}): MemoryStore {
  const visits: StoredVisit[] = [];
  const events: EventRow[] = [];
  const profileViews: ProfileViewRow[] = [];
  return {
    visits,
    events,
    profileViews,
    async saveVisit(row) {
      if (!visits.some((existing) => existing.id === row.id)) visits.push({ ...row, started_at: new Date().toISOString() });
    },
    async saveEvents(rows) {
      events.push(...rows);
    },
    async summary() {
      return fixtures.summary ?? EMPTY_SUMMARY;
    },
    async listVisits({ before, limit }) {
      return visits
        .filter((visit) => before === undefined || visit.started_at < before)
        .sort((a, b) => b.started_at.localeCompare(a.started_at))
        .slice(0, limit);
    },
    async visitEvents(visitId) {
      return events.filter((event) => event.visit_id === visitId).sort((a, b) => a.at.localeCompare(b.at));
    },
    async stats() {
      return fixtures.stats ?? EMPTY_STATS;
    },
    async ping() {},
    async recordProfileView(row) {
      profileViews.push(row);
    },
    async profileCard() {
      return fixtures.profileCard ?? EMPTY_PROFILE_CARD;
    },
  };
}

export interface SupabaseConfig {
  url: string;
  key: string;
}

const defaultFetch: typeof fetch = (input, init) => fetch(input, init);

export function supabaseHeaders(key: string, extra: Record<string, string> = {}): Headers {
  const headers = new Headers({ apikey: key, 'content-type': 'application/json', ...extra });
  if (key.startsWith('eyJ')) headers.set('authorization', `Bearer ${key}`);
  return headers;
}

export function supabaseStore(config: SupabaseConfig, fetcher: typeof fetch = defaultFetch): AnalyticsStore {
  const base = `${config.url.replace(/\/+$/, '')}/rest/v1`;

  async function call(path: string, init: { body?: unknown; prefer?: string } = {}): Promise<Response> {
    const response = await fetcher(`${base}/${path}`, {
      method: init.body === undefined ? 'GET' : 'POST',
      headers: supabaseHeaders(config.key, init.prefer ? { prefer: init.prefer } : {}),
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (!response.ok) throw new Error(`Supabase refused ${path.split('?')[0]}: ${response.status} ${await response.text()}`);
    return response;
  }

  return {
    async saveVisit(row) {
      await call('visits?on_conflict=id', { body: row, prefer: 'resolution=ignore-duplicates,return=minimal' });
    },
    async saveEvents(rows) {
      if (rows.length === 0) return;
      await call('events', { body: rows, prefer: 'return=minimal' });
    },
    async summary() {
      return (await call('rpc/analytics_summary', { body: {} })).json<Summary>();
    },
    async listVisits({ before, limit }) {
      const query = new URLSearchParams({ select: '*', order: 'started_at.desc', limit: String(limit) });
      if (before !== undefined) query.set('started_at', `lt.${before}`);
      return (await call(`visits?${query.toString().replace(/%2C/g, ',').replace(/%2A/g, '*')}`)).json<StoredVisit[]>();
    },
    async visitEvents(visitId) {
      const query = new URLSearchParams({ select: 'visit_id,name,at,props', visit_id: `eq.${visitId}`, order: 'at.asc,id.asc' });
      return (await call(`events?${query.toString().replace(/%2C/g, ',')}`)).json<EventRow[]>();
    },
    async stats(from, to) {
      return (await call('rpc/analytics_stats', { body: { range_from: from, range_to: to } })).json<Stats>();
    },
    async ping() {
      await (await call('visits?select=id&limit=1')).arrayBuffer();
    },
    async recordProfileView(row) {
      await call('profile_views', { body: row, prefer: 'return=minimal' });
    },
    async profileCard() {
      return (await call('rpc/profile_card', { body: {} })).json<ProfileCard>();
    },
  };
}
