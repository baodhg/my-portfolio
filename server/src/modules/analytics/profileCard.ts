import type { Api } from '../registry.ts';
import type { StoreFor } from './module.ts';
import type { ProfileCard } from './store.ts';

export type CardTheme = 'dark' | 'light';

const GITHUB_PROXY = /github-camo/i;
const NUMBER = new Intl.NumberFormat('en-US');

const THEMES: Record<CardTheme, { background: string; edgeFrom: string; edgeTo: string; ink: string; soft: string; left: string; centre: string; right: string; track: string; divider: string }> = {
  dark: {
    background: '#05060b',
    edgeFrom: '#35d6ff',
    edgeTo: '#ff2d78',
    ink: '#eaf2ff',
    soft: '#8b9bb4',
    left: '#35d6ff',
    centre: '#ff2d78',
    right: '#35d6ff',
    track: '#1b2130',
    divider: '#232a3a',
  },
  light: {
    background: '#ffffff',
    edgeFrom: '#2f7dff',
    edgeTo: '#ff7f32',
    ink: '#111a2b',
    soft: '#5b6b85',
    left: '#2f7dff',
    centre: '#ff5a5f',
    right: '#2f7dff',
    track: '#e6ebf3',
    divider: '#dfe5ee',
  },
};

function count(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? NUMBER.format(value) : '—';
}

export function renderProfileCard(card: ProfileCard | null, theme: CardTheme): string {
  const colour = THEMES[theme];
  const font = `font-family="'Segoe UI', Ubuntu, 'Helvetica Neue', sans-serif"`;
  const today = card && Number.isFinite(card.profileViewsToday) ? `+${count(card.profileViewsToday)} today` : 'live from api.baodhg.id.vn';
  const reach =
    card && Number.isFinite(card.countries)
      ? `${count(card.countries)} ${card.countries === 1 ? 'country' : 'countries'} · ${count(card.portfolioViews)} ${card.portfolioViews === 1 ? 'view' : 'views'}`
      : 'baodhg.id.vn';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" role="img" aria-label="GitHub profile views and portfolio visitors">
  <defs>
    <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colour.edgeFrom}"/><stop offset="1" stop-color="${colour.edgeTo}"/></linearGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colour.edgeTo}"/><stop offset="1" stop-color="${colour.edgeFrom}"/></linearGradient>
  </defs>
  <rect x="1" y="1" width="493" height="193" rx="6" fill="${colour.background}" stroke="url(#edge)" stroke-width="1.5"/>
  <line x1="165" y1="28" x2="165" y2="170" stroke="${colour.divider}"/>
  <line x1="330" y1="28" x2="330" y2="170" stroke="${colour.divider}"/>
  <g text-anchor="middle" ${font}>
    <text x="82.5" y="78" font-size="28" font-weight="700" fill="${colour.left}">${count(card?.profileViews)}</text>
    <text x="82.5" y="114" font-size="14" fill="${colour.ink}">Profile views</text>
    <text x="82.5" y="142" font-size="12" fill="${colour.soft}">${today}</text>
    <circle cx="247.5" cy="71" r="40" fill="none" stroke="${colour.track}" stroke-width="5"/>
    <circle cx="247.5" cy="71" r="40" fill="none" stroke="url(#ring)" stroke-width="5" stroke-dasharray="190 62" transform="rotate(-90 247.5 71)" stroke-linecap="round"/>
    <text x="247.5" y="80" font-size="26" font-weight="700" fill="${colour.ink}">${count(card?.visitors)}</text>
    <text x="247.5" y="140" font-size="14" font-weight="700" fill="${colour.centre}">Portfolio visitors</text>
    <text x="247.5" y="162" font-size="12" fill="${colour.soft}">${reach}</text>
    <text x="412.5" y="78" font-size="28" font-weight="700" fill="${colour.right}">${count(card?.fromGithub)}</text>
    <text x="412.5" y="114" font-size="14" fill="${colour.ink}">From GitHub</text>
    <text x="412.5" y="142" font-size="12" fill="${colour.soft}">walked into the 3D room</text>
  </g>
</svg>`;
}

export function mountProfileCard(routes: Api, storeFor: StoreFor): void {
  routes.get('/github.svg', async (c) => {
    const theme: CardTheme = c.req.query('theme') === 'light' ? 'light' : 'dark';
    const store = storeFor(c.env);
    const agent = c.req.header('user-agent') ?? '';
    if (GITHUB_PROXY.test(agent)) {
      const cf = c.req.raw.cf as Partial<IncomingRequestCfProperties> | undefined;
      try {
        await store.recordProfileView({ page: 'github', user_agent: agent.slice(0, 200), colo: typeof cf?.colo === 'string' ? cf.colo : null });
      } catch (error) {
        console.error(`profile view not recorded: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    let card: ProfileCard | null = null;
    try {
      card = await store.profileCard();
    } catch (error) {
      console.error(`profile card not read: ${error instanceof Error ? error.message : String(error)}`);
    }
    return new Response(renderProfileCard(card, theme), {
      headers: {
        'content-type': 'image/svg+xml; charset=utf-8',
        'cache-control': 'no-cache, no-store, must-revalidate, max-age=0',
        expires: '0',
        pragma: 'no-cache',
      },
    });
  });
}
