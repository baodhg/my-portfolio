import type { VisitRow } from './visit.ts';

export type EventProps = Record<string, string | number | boolean>;

export interface EventRow {
  visit_id: string;
  name: string;
  at: string;
  props: EventProps;
}

export interface Summary {
  views: number;
  visitors: number;
  since: string | null;
  countries: { country: string; views: number }[];
}

export interface AnalyticsStore {
  saveVisit(row: VisitRow): Promise<void>;
  saveEvents(rows: readonly EventRow[]): Promise<void>;
  summary(): Promise<Summary>;
}

export interface MemoryStore extends AnalyticsStore {
  visits: VisitRow[];
  events: EventRow[];
}

export const EMPTY_SUMMARY: Summary = { views: 0, visitors: 0, since: null, countries: [] };

export function memoryStore(fixtures: { summary?: Summary } = {}): MemoryStore {
  const visits: VisitRow[] = [];
  const events: EventRow[] = [];
  return {
    visits,
    events,
    async saveVisit(row) {
      if (!visits.some((existing) => existing.id === row.id)) visits.push(row);
    },
    async saveEvents(rows) {
      events.push(...rows);
    },
    async summary() {
      return fixtures.summary ?? EMPTY_SUMMARY;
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

  async function send(path: string, body: unknown, prefer?: string): Promise<Response> {
    const response = await fetcher(`${base}/${path}`, {
      method: 'POST',
      headers: supabaseHeaders(config.key, prefer ? { prefer } : {}),
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Supabase refused ${path}: ${response.status} ${await response.text()}`);
    return response;
  }

  return {
    async saveVisit(row) {
      await send('visits?on_conflict=id', row, 'resolution=ignore-duplicates,return=minimal');
    },
    async saveEvents(rows) {
      if (rows.length === 0) return;
      await send('events', rows, 'return=minimal');
    },
    async summary() {
      return (await send('rpc/analytics_summary', {})).json<Summary>();
    },
  };
}
