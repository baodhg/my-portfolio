import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const migrations = ['0001_analytics.sql', '0002_profile_views.sql', '0003_github_snapshots.sql', '0004_analytics_live.sql'].map((file) => readFileSync(new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8'));

const FIRST = '00000000-0000-4000-8000-000000000001';
const SECOND = '00000000-0000-4000-8000-000000000002';
const BOT = '00000000-0000-4000-8000-00000000000b';
let db: PGlite;

async function visit(id: string, visitor: string, started: string, fields: Record<string, unknown> = {}): Promise<void> {
  const row = { id, visitor_id: visitor, started_at: started, ...fields };
  const columns = Object.keys(row);
  await db.query(`insert into public.visits (${columns.join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row));
}

async function live(viewer: string | null = null): Promise<Record<string, any>> {
  const { rows } = await db.query<{ body: Record<string, any> }>('select public.analytics_live($1::uuid) as body', [viewer]);
  return rows[0]?.body ?? {};
}

beforeEach(async () => {
  db = new PGlite();
  for (const migration of migrations) await db.exec(migration);
  await visit('10000000-0000-4000-8000-000000000001', FIRST, '2026-11-16T03:00:00Z', { country: 'VN', city: 'Ho Chi Minh City', ip: '113.161.1.2', user_agent: 'Mozilla' });
  await visit('10000000-0000-4000-8000-000000000002', SECOND, '2026-11-17T03:00:00Z', { country: 'US' });
  await visit('10000000-0000-4000-8000-000000000003', BOT, '2026-11-15T03:00:00Z', { country: 'DE', is_bot: true });
  await db.query("insert into public.events (visit_id, name, props, at) values ($1, 'project_open', '{\"project\":\"qizhub\"}', now() - interval '4 minutes'), ($1, 'project_open', '{\"project\":\"secret-thing\"}', now() - interval '6 minutes'), ($2, 'enter_room', '{}', now() - interval '1 minute'), ($3, 'enter_room', '{}', now())", ['10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003']);
});

describe('analytics_live', () => {
  it('lists recent events newest first with only country, minutes and public project ids', async () => {
    const body = await live();
    expect(body.events).toEqual([
      { name: 'enter_room', country: 'US', minutesAgo: 1, project: null },
      { name: 'project_open', country: 'VN', minutesAgo: 4, project: 'qizhub' },
      { name: 'project_open', country: 'VN', minutesAgo: 6, project: null },
    ]);
    expect(JSON.stringify(body)).not.toMatch(/113\.161|Ho Chi Minh|Mozilla|10000000-|00000000-|secret-thing/);
  });

  it('counts countries and visitors without bots', async () => {
    const body = await live();
    expect(body.countries).toEqual([{ country: 'US', views: 1 }, { country: 'VN', views: 1 }]);
    expect(body.visitors).toBe(2);
    expect(body.you).toBeNull();
  });

  it('tells a returning viewer their own place in line, and a new one the next number', async () => {
    expect((await live(SECOND)).you).toEqual({ number: 2 });
    expect((await live(FIRST)).you).toEqual({ number: 1 });
    expect((await live('00000000-0000-4000-8000-00000000000f')).you).toEqual({ number: 3 });
  });
});
