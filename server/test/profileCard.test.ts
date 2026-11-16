import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/env.ts';
import { analyticsModule } from '../src/modules/analytics/module.ts';
import { renderProfileCard } from '../src/modules/analytics/profileCard.ts';
import { memoryStore, supabaseStore, type ProfileCard } from '../src/modules/analytics/store.ts';

const ENV: Env = { ALLOWED_ORIGINS: 'https://baodhg.id.vn', SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SECRET_KEY: 'k', ADMIN_USER_IDS: '' };
const CAMO = 'github-camo (876de43e)';
const CARD: ProfileCard = { profileViews: 27646, profileViewsToday: 36, portfolioViews: 1350, visitors: 912, fromGithub: 135, countries: 14 };

function setup(card: ProfileCard | null = CARD) {
  const store = memoryStore({ profileCard: card ?? undefined });
  if (card === null) store.profileCard = async () => Promise.reject(new Error('database asleep'));
  const app = createApp([analyticsModule(() => store, { cache: null })]);
  const get = (agent = CAMO, query = '') => app.request(`/v1/analytics/github.svg${query}`, { headers: { 'user-agent': agent, 'cf-connecting-ip': '140.82.115.1' } }, ENV);
  return { store, get };
}

describe('GET /v1/analytics/github.svg', () => {
  it('serves an SVG that GitHub must fetch again on every profile view', async () => {
    const response = await setup().get();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/svg+xml; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate, max-age=0');
    expect(response.headers.get('expires')).toBe('0');
    expect(await response.text()).toMatch(/^<svg [^>]*width="495" height="195"/);
  });

  it('counts one profile view per fetch from the GitHub image proxy', async () => {
    const { store, get } = setup();
    await get();
    await get();
    expect(store.profileViews).toHaveLength(2);
    expect(store.profileViews[0]).toMatchObject({ page: 'github', user_agent: CAMO });
  });

  it('shows the card to anyone else without counting them', async () => {
    const { store, get } = setup();
    const response = await get('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0.0.0');
    expect(response.status).toBe(200);
    expect(store.profileViews).toHaveLength(0);
  });

  it('prints the numbers with thousands separators', async () => {
    const svg = await (await setup().get()).text();
    expect(svg).toContain('>27,646<');
    expect(svg).toContain('>912<');
    expect(svg).toContain('>135<');
  });

  it('still draws a card with placeholders when the database is unreachable', async () => {
    const response = await setup(null).get();
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('>—<');
  });

  it('has a light version for the light GitHub theme', async () => {
    const dark = await (await setup().get(CAMO, '?theme=dark')).text();
    const light = await (await setup().get(CAMO, '?theme=light')).text();
    expect(dark).not.toEqual(light);
    expect(light).toContain('#ffffff');
  });
});

describe('renderProfileCard', () => {
  it('writes one country and one view in the singular', () => {
    const svg = renderProfileCard({ ...CARD, countries: 1, portfolioViews: 1 }, 'dark');
    expect(svg).toContain('1 country · 1 view<');
    expect(renderProfileCard(CARD, 'dark')).toContain('14 countries · 1,350 views<');
  });

  it('escapes nothing it does not own: every value is a formatted number', () => {
    const svg = renderProfileCard({ ...CARD, profileViews: Number.NaN }, 'dark');
    expect(svg).not.toContain('NaN');
    expect(svg).toContain('>—<');
  });
});

describe('supabaseStore profile card', () => {
  it('records a view and reads the card over PostgREST', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
      return String(input).includes('rpc') ? Response.json(CARD) : new Response(null, { status: 201 });
    };
    const store = supabaseStore({ url: 'https://demo.supabase.co', key: 'k' }, fetcher);
    await store.recordProfileView({ page: 'github', user_agent: CAMO, colo: 'SIN' });
    expect(await store.profileCard()).toEqual(CARD);
    expect(calls).toEqual([
      { url: 'https://demo.supabase.co/rest/v1/profile_views', body: { page: 'github', user_agent: CAMO, colo: 'SIN' } },
      { url: 'https://demo.supabase.co/rest/v1/rpc/profile_card', body: {} },
    ]);
  });
});
