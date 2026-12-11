import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const migrations = ['0001_analytics.sql', '0002_profile_views.sql', '0003_github_snapshots.sql', '0004_analytics_live.sql', '0005_github_aggregates.sql', '0006_flow.sql'].map((file) => readFileSync(new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8'));

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  for (const migration of migrations) await db.exec(migration);
});

async function downloads(rows: [string, number][]): Promise<void> {
  await db.query('select public.npm_downloads_save($1::jsonb)', [JSON.stringify({ package: 'flow-harness', days: rows.map(([day, count]) => ({ day, downloads: count })) })]);
}

describe('flow schema', () => {
  it('keeps every table behind row level security with no policy', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>("select relname, relrowsecurity from pg_class where relname in ('npm_downloads', 'flow_snapshots', 'achievements') order by relname");
    expect(rows).toEqual([
      { relname: 'achievements', relrowsecurity: true },
      { relname: 'flow_snapshots', relrowsecurity: true },
      { relname: 'npm_downloads', relrowsecurity: true },
    ]);
    const policies = await db.query("select 1 from pg_policies where tablename in ('npm_downloads', 'flow_snapshots', 'achievements')");
    expect(policies.rows).toEqual([]);
  });

  it('replaces a day npm reported again instead of adding a second row', async () => {
    await downloads([['2026-12-01', 3], ['2026-12-02', 5]]);
    await downloads([['2026-12-02', 9], ['2026-12-03', 1]]);
    const { rows } = await db.query<{ day: string; downloads: number }>("select day::text, downloads from public.npm_downloads where package = 'flow-harness' order by day");
    expect(rows).toEqual([
      { day: '2026-12-01', downloads: 3 },
      { day: '2026-12-02', downloads: 9 },
      { day: '2026-12-03', downloads: 1 },
    ]);
  });

  it('sums npm downloads into totals, the last 30 days and weekly buckets', async () => {
    await downloads([['2026-01-05', 100], ['2026-12-01', 7], ['2026-12-09', 3]]);
    const { rows } = await db.query<{ body: Record<string, any> }>("select public.npm_summary('flow-harness', '2026-12-10'::date) as body");
    const body = rows[0]!.body;
    expect(body.total).toBe(110);
    expect(body.last30).toBe(10);
    expect(body.since).toBe('2026-01-05');
    expect(body.weeks.at(-1)).toEqual({ week: '2026-12-07', downloads: 3 });
    expect(body.weeks).toHaveLength(26);
  });

  it('keeps only the 48 newest flow snapshots', async () => {
    for (let n = 1; n <= 49; n++) await db.query('select public.flow_snapshot_save($1::jsonb)', [JSON.stringify({ n })]);
    const { rows } = await db.query<{ count: number; oldest: number }>("select count(*)::int as count, min((body->>'n')::int) as oldest from public.flow_snapshots");
    expect(rows).toEqual([{ count: 48, oldest: 2 }]);
  });

  it('refuses an achievement without a title or with a non-https link', async () => {
    await expect(db.query("insert into public.achievements (happened_on, project, title) values ('2026-12-11', 'flow', '')")).rejects.toThrow();
    await expect(db.query("insert into public.achievements (happened_on, project, title, link) values ('2026-12-11', 'flow', 'x', 'javascript:alert(1)')")).rejects.toThrow();
    await db.query("insert into public.achievements (happened_on, project, title, metric, value, unit, link) values ('2026-12-11', 'flow', 'Released 1.5.0', 'tokens', -60, '%', 'https://github.com/baodhg/FLOW')");
    const { rows } = await db.query<{ id: string }>('select id from public.achievements');
    expect(rows[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('shows FLOW project opens in the live feed', async () => {
    const visit = crypto.randomUUID();
    await db.query("insert into public.visits (id, visitor_id, started_at, country) values ($1, $2, now(), 'VN')", [visit, crypto.randomUUID()]);
    await db.query("insert into public.events (visit_id, name, props, at) values ($1, 'project_open', '{\"project\":\"flow\"}', now())", [visit]);
    const { rows } = await db.query<{ body: { events: { project: string | null }[] } }>('select public.analytics_live(null) as body');
    expect(rows[0]!.body.events[0]?.project).toBe('flow');
  });
});
