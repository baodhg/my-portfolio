import { describe, expect, it } from 'vitest';
import { supabaseStore, type EventRow } from '../src/modules/analytics/store.ts';
import type { VisitRow } from '../src/modules/analytics/visit.ts';

type Call = { url: string; init: RequestInit };

function recorder(status = 201) {
  const calls: Call[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(null, { status });
  };
  return { calls, fetcher };
}

const header = (call: Call | undefined, name: string) => new Headers(call?.init.headers).get(name);
const VISIT = { id: crypto.randomUUID() } as VisitRow;

describe('supabaseStore', () => {
  it('inserts a visit once, ignoring a repeat of the same id', async () => {
    const { calls, fetcher } = recorder();
    const store = supabaseStore({ url: 'https://demo.supabase.co', key: 'sb_secret_x' }, fetcher);
    await store.saveVisit(VISIT);
    expect(calls[0]?.url).toBe('https://demo.supabase.co/rest/v1/visits?on_conflict=id');
    expect(header(calls[0], 'prefer')).toBe('resolution=ignore-duplicates,return=minimal');
    expect(header(calls[0], 'apikey')).toBe('sb_secret_x');
    expect(header(calls[0], 'authorization')).toBeNull();
  });

  it('sends a legacy service role key as a bearer token too', async () => {
    const { calls, fetcher } = recorder();
    const store = supabaseStore({ url: 'https://demo.supabase.co/', key: 'eyJhbGciOi.legacy' }, fetcher);
    const events: EventRow[] = [{ visit_id: VISIT.id, name: 'view', at: '2026-11-16T03:00:00.000Z', props: {} }];
    await store.saveEvents(events);
    expect(calls[0]?.url).toBe('https://demo.supabase.co/rest/v1/events');
    expect(header(calls[0], 'authorization')).toBe('Bearer eyJhbGciOi.legacy');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(events);
  });

  it('fails loudly when Supabase refuses the write', async () => {
    const { fetcher } = recorder(401);
    const store = supabaseStore({ url: 'https://demo.supabase.co', key: 'bad' }, fetcher);
    await expect(store.saveEvents([{ visit_id: VISIT.id, name: 'view', at: '', props: {} }])).rejects.toThrow(/401/);
  });

  it('skips the request when there is nothing to save', async () => {
    const { calls, fetcher } = recorder();
    await supabaseStore({ url: 'https://demo.supabase.co', key: 'k' }, fetcher).saveEvents([]);
    expect(calls).toHaveLength(0);
  });
});
