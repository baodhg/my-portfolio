import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const migrations = ['0001_analytics.sql', '0002_profile_views.sql', '0003_github_snapshots.sql', '0005_github_aggregates.sql'].map((file) => readFileSync(new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8'));

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  for (const migration of migrations) await db.exec(migration);
});

async function save(n: number): Promise<void> {
  await db.query('select public.github_snapshot_save($1::jsonb)', [JSON.stringify({ n })]);
}

describe('github aggregate schema', () => {
  it('keeps the 30 newest aggregates behind row level security', async () => {
    for (let n = 1; n <= 31; n++) await db.query('select public.github_aggregate_save($1::jsonb)', [JSON.stringify({ n })]);
    const { rows } = await db.query<{ count: number; oldest: number }>("select count(*)::int as count, min((body->>'n')::int) as oldest from public.github_aggregates");
    expect(rows).toEqual([{ count: 30, oldest: 2 }]);
    const security = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where relname = 'github_aggregates'");
    expect(security.rows).toEqual([{ relrowsecurity: true }]);
  });
});

describe('github snapshot schema', () => {
  it('keeps row level security on with no policy, so only the service role can read', async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where relname = 'github_snapshots'");
    expect(rows).toEqual([{ relrowsecurity: true }]);
    const policies = await db.query("select 1 from pg_policies where tablename = 'github_snapshots'");
    expect(policies.rows).toEqual([]);
  });

  it('keeps only the 48 newest snapshots', async () => {
    for (let n = 1; n <= 49; n++) await save(n);
    const { rows } = await db.query<{ count: number; oldest: number; newest: number }>("select count(*)::int as count, min((body->>'n')::int) as oldest, max((body->>'n')::int) as newest from public.github_snapshots");
    expect(rows).toEqual([{ count: 48, oldest: 2, newest: 49 }]);
  });

  it('returns the newest snapshots first', async () => {
    for (let n = 1; n <= 3; n++) await save(n);
    const { rows } = await db.query<{ body: { n: number } }>('select body from public.github_snapshots order by taken_at desc, id desc limit 2');
    expect(rows.map((row) => row.body.n)).toEqual([3, 2]);
  });
});
