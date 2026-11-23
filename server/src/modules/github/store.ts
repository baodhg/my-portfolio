import { defaultFetch, restClient, type SupabaseConfig } from '../../supabase/rest.ts';
import type { Aggregate } from './ingest.ts';

export const SNAPSHOTS_KEPT = 48;

export interface GithubStore {
  saveSnapshot(body: unknown): Promise<void>;
  recentSnapshots(limit: number): Promise<unknown[]>;
  saveAggregate(body: Aggregate): Promise<void>;
  latestAggregate(): Promise<Aggregate | null>;
}

export function githubMemoryStore(): GithubStore & { snapshots: unknown[] } {
  const snapshots: unknown[] = [];
  let aggregate: Aggregate | null = null;
  return {
    snapshots,
    async saveAggregate(body) {
      aggregate = structuredClone(body);
    },
    async latestAggregate() {
      return aggregate ? structuredClone(aggregate) : null;
    },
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
    async saveAggregate(body) {
      await (await call('rpc/github_aggregate_save', { body: { aggregate: body } })).arrayBuffer();
    },
    async latestAggregate() {
      const rows = await (await call('github_aggregates?select=body&order=received_at.desc,id.desc&limit=1')).json<{ body: Aggregate }[]>();
      return rows[0]?.body ?? null;
    },
    async saveSnapshot(body) {
      await (await call('rpc/github_snapshot_save', { body: { snapshot: body } })).arrayBuffer();
    },
    async recentSnapshots(limit) {
      const rows = await (await call(`github_snapshots?select=body&order=taken_at.desc,id.desc&limit=${Math.max(1, Math.floor(limit))}`)).json<{ body: unknown }[]>();
      return rows.map((row) => row.body);
    },
  };
}
