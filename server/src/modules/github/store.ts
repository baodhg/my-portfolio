import { defaultFetch, restClient, type SupabaseConfig } from '../../supabase/rest.ts';

export const SNAPSHOTS_KEPT = 48;

export interface GithubStore {
  saveSnapshot(body: unknown): Promise<void>;
  recentSnapshots(limit: number): Promise<unknown[]>;
}

export function githubMemoryStore(): GithubStore & { snapshots: unknown[] } {
  const snapshots: unknown[] = [];
  return {
    snapshots,
    async saveSnapshot(body) {
      snapshots.unshift(structuredClone(body));
      snapshots.splice(SNAPSHOTS_KEPT);
    },
    async recentSnapshots(limit) {
      return snapshots.slice(0, limit).map((body) => structuredClone(body));
    },
  };
}

export function githubSupabaseStore(config: SupabaseConfig, fetcher: typeof fetch = defaultFetch): GithubStore {
  const call = restClient(config, fetcher);
  return {
    async saveSnapshot(body) {
      await (await call('rpc/github_snapshot_save', { body: { snapshot: body } })).arrayBuffer();
    },
    async recentSnapshots(limit) {
      const rows = await (await call(`github_snapshots?select=body&order=taken_at.desc,id.desc&limit=${Math.max(1, Math.floor(limit))}`)).json<{ body: unknown }[]>();
      return rows.map((row) => row.body);
    },
  };
}
