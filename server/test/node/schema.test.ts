import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const migrations = ['0001_analytics.sql', '0002_profile_views.sql'].map((file) => readFileSync(new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8'));

const ALICE = '00000000-0000-4000-8000-00000000000a';
const BOT = '00000000-0000-4000-8000-00000000000b';

let db: PGlite;

async function visit(id: string, visitor: string, fields: Record<string, unknown> = {}): Promise<void> {
  const row = { id, visitor_id: visitor, started_at: '2026-11-16T03:00:00Z', ...fields };
  const columns = Object.keys(row);
  await db.query(
    `insert into public.visits (${columns.join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(row),
  );
}

async function event(visitId: string, name: string, props: Record<string, unknown> = {}): Promise<void> {
  await db.query('insert into public.events (visit_id, name, props, at) values ($1, $2, $3, $4)', [visitId, name, props, '2026-11-16T03:01:00Z']);
}

beforeEach(async () => {
  db = new PGlite();
  for (const migration of migrations) await db.exec(migration);
  await visit('10000000-0000-4000-8000-000000000001', ALICE, { utm_source: 'zalo', zarsrc: '30', country: 'VN', ip: '113.161.1.2' });
  await visit('10000000-0000-4000-8000-000000000002', ALICE, { referrer_host: 'github.com', country: 'VN' });
  await visit('10000000-0000-4000-8000-000000000003', BOT, { is_bot: true, country: 'US' });
  await event('10000000-0000-4000-8000-000000000001', 'link_click', { href: 'https://github.com/baodhg' });
  await event('10000000-0000-4000-8000-000000000002', 'project_open', { project: 'qizhub' });
  await event('10000000-0000-4000-8000-000000000003', 'link_click', { href: 'https://github.com/baodhg' });
});

describe('analytics schema', () => {
  it('counts views and unique visitors per day without bots', async () => {
    const { rows } = await db.query('select day::text, views::int, visitors::int from public.daily_views');
    expect(rows).toEqual([{ day: '2026-11-16', views: 2, visitors: 1 }]);
  });

  it('attributes each view to utm, zalo, referrer or direct', async () => {
    await visit('10000000-0000-4000-8000-000000000004', BOT.replace('b', 'c'), { zarsrc: '30' });
    await visit('10000000-0000-4000-8000-000000000005', BOT.replace('b', 'd'));
    const { rows } = await db.query<{ source: string; views: number }>('select source, views::int from public.traffic_sources order by source');
    expect(rows).toEqual([
      { source: 'direct', views: 1 },
      { source: 'github.com', views: 1 },
      { source: 'zalo', views: 2 },
    ]);
  });

  it('counts link clicks and project opens from real visitors only', async () => {
    const links = await db.query('select href, clicks::int from public.link_clicks');
    expect(links.rows).toEqual([{ href: 'https://github.com/baodhg', clicks: 1 }]);
    const projects = await db.query('select project, opens::int from public.project_opens');
    expect(projects.rows).toEqual([{ project: 'qizhub', opens: 1 }]);
  });

  it('rejects an event name outside the allowed list', async () => {
    await expect(event('10000000-0000-4000-8000-000000000001', 'drop_tables')).rejects.toThrow();
  });

  it('summarises totals and top countries for the public', async () => {
    const { rows } = await db.query<{ summary: unknown }>('select public.analytics_summary() as summary');
    expect(rows[0]?.summary).toEqual({
      views: 2,
      visitors: 1,
      since: '2026-11-16T03:00:00+00:00',
      countries: [{ country: 'VN', views: 2 }],
    });
  });

  it('reports a date range in detail for the owner', async () => {
    const { rows } = await db.query<{ stats: Record<string, unknown> }>(
      "select public.analytics_stats('2026-11-16T00:00:00Z', '2026-11-17T00:00:00Z') as stats",
    );
    expect(rows[0]?.stats).toEqual({
      days: [{ day: '2026-11-16', views: 2, visitors: 1 }],
      sources: [
        { source: 'github.com', views: 1 },
        { source: 'zalo', views: 1 },
      ],
      links: [{ href: 'https://github.com/baodhg', clicks: 1 }],
      countries: [{ country: 'VN', views: 2 }],
      projects: [{ project: 'qizhub', opens: 1 }],
      events: [
        { name: 'link_click', count: 1 },
        { name: 'project_open', count: 1 },
      ],
    });
  });

  it('keeps every row out of reach of anonymous clients', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relname in ('visits', 'events') order by relname",
    );
    expect(rows).toEqual([
      { relname: 'events', relrowsecurity: true },
      { relname: 'visits', relrowsecurity: true },
    ]);
  });

  it('counts GitHub profile views next to portfolio visits for the profile card', async () => {
    await visit('10000000-0000-4000-8000-000000000009', ALICE, { utm_source: 'github', country: 'VN' });
    await db.query("insert into public.profile_views (page, at) values ('github', now()), ('github', now() - interval '3 days'), ('other', now())");
    const { rows } = await db.query<{ card: Record<string, number> }>('select public.profile_card() as card');
    expect(rows[0]?.card).toEqual({ profileViews: 2, profileViewsToday: 1, portfolioViews: 3, visitors: 1, fromGithub: 2, countries: 1 });
  });

  it('keeps profile views out of reach of anonymous clients', async () => {
    const { rows } = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where relname = 'profile_views'");
    expect(rows[0]?.relrowsecurity).toBe(true);
  });
});
