import { describe, expect, it } from 'vitest';
import { githubMemoryStore, githubSupabaseStore } from '../src/modules/github/store.ts';

function recorder(responses: unknown[]): { fetcher: typeof fetch; calls: { url: string; method: string; body: unknown; headers: Headers }[] } {
  const calls: { url: string; method: string; body: unknown; headers: Headers }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined, headers: new Headers(init?.headers) });
    return new Response(JSON.stringify(responses.shift() ?? null), { status: 200 });
  }) as typeof fetch;
  return { fetcher, calls };
}

describe('github snapshot store', () => {
  it('saves through the pruning function and reads the newest snapshots first', async () => {
    const { fetcher, calls } = recorder([null, [{ body: { n: 2 } }, { body: { n: 1 } }]]);
    const store = githubSupabaseStore({ url: 'https://example.supabase.co/', key: 'sb_secret_x' }, fetcher);
    await store.saveSnapshot({ n: 3 });
    expect(await store.recentSnapshots(2)).toEqual([{ n: 2 }, { n: 1 }]);
    expect(calls[0]).toMatchObject({ url: 'https://example.supabase.co/rest/v1/rpc/github_snapshot_save', method: 'POST', body: { snapshot: { n: 3 } } });
    expect(calls[0]?.headers.get('apikey')).toBe('sb_secret_x');
    expect(calls[1]).toMatchObject({ url: 'https://example.supabase.co/rest/v1/github_snapshots?select=body&order=taken_at.desc,id.desc&limit=2', method: 'GET' });
  });

  it('reports a refused write instead of hiding it', async () => {
    const fetcher = (async () => new Response('nope', { status: 500 })) as typeof fetch;
    await expect(githubSupabaseStore({ url: 'https://example.supabase.co', key: 'k' }, fetcher).saveSnapshot({})).rejects.toThrow(/500/);
  });

  it('keeps 48 snapshots in memory, newest first', async () => {
    const store = githubMemoryStore();
    for (let n = 1; n <= 49; n++) await store.saveSnapshot({ n });
    const recent = await store.recentSnapshots(100);
    expect(recent).toHaveLength(48);
    expect(recent[0]).toEqual({ n: 49 });
    expect(recent.at(-1)).toEqual({ n: 2 });
  });
});
