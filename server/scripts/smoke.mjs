import { randomBytes, randomUUID } from 'node:crypto';
import { API, isMain, loadEnv, management, sql, supabaseKeyHeaders } from './ops.mjs';

const MARK = 'smoke-test';
const BOT_AGENT = 'baodhg-smoke curl/8';
const BROWSER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

const results = [];

function check(name, pass, detail = '') {
  results.push({ name, pass: Boolean(pass) });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

function visitBody(site, overrides = {}, events = [{ name: 'view', at: Date.now() }]) {
  return {
    visit: {
      id: randomUUID(),
      visitorId: randomUUID(),
      url: `${site}/?zarsrc=30&utm_source=${MARK}&utm_medium=zalo&utm_campaign=zalo`,
      referrer: 'https://www.facebook.com/some/post',
      language: 'vi-VN',
      screen: '390x844',
      ...overrides,
    },
    events,
  };
}

function collect(site, body, { origin = site, agent = BOT_AGENT, raw } = {}) {
  return fetch(`${API}/v1/analytics/collect`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain;charset=UTF-8', 'user-agent': agent, ...(origin ? { origin } : {}) },
    body: raw ?? JSON.stringify(body),
  });
}

async function one(token, ref, query) {
  const result = await sql(token, ref, query);
  return Array.isArray(result.body) ? (result.body[0] ?? null) : null;
}

async function totals(token, ref) {
  const row = await one(token, ref, 'select public.analytics_summary() as summary');
  return row?.summary ?? { views: Number.NaN };
}

async function main() {
  const env = loadEnv();
  const site = env.SITE_URL;
  const ref = env.SUPABASE_PROJECT_REF;
  const token = env.SUPABASE_ACCESS_TOKEN ?? '';
  const secret = env.SUPABASE_SECRET_KEY ?? '';
  const supabase = `https://${ref}.supabase.co`;
  if (!token.startsWith('sbp_') || !secret) throw new Error('server/.env needs SUPABASE_ACCESS_TOKEN and SUPABASE_SECRET_KEY');
  const created = [];
  let testUserId = null;

  try {
    console.log('\n-- service');
    const health = await fetch(`${API}/v1/health`);
    check('health answers 200 {ok:true}', health.status === 200 && (await health.json()).ok === true);
    const missing = await fetch(`${API}/v1/nothing-here`);
    check('unknown path answers 404 JSON', missing.status === 404 && (await missing.json()).error === 'not_found');

    console.log('\n-- collect: happy path');
    const preflight = await fetch(`${API}/v1/analytics/collect`, { method: 'OPTIONS', headers: { origin: site, 'access-control-request-method': 'POST' } });
    check('preflight from the site is allowed', preflight.status === 204 && preflight.headers.get('access-control-allow-origin') === site);
    const timings = [];
    const first = visitBody(site, {}, [
      { name: 'view', at: Date.now() },
      { name: 'enter_room', at: Date.now() },
      { name: 'link_click', at: Date.now(), props: { href: 'https://github.com/baodhg', label: '@baodhg' } },
    ]);
    created.push(first.visit.id);
    let started = performance.now();
    const stored = await collect(site, first);
    timings.push(performance.now() - started);
    check('a valid batch answers 204 with CORS for the site', stored.status === 204 && stored.headers.get('access-control-allow-origin') === site);
    const row = await one(
      token,
      ref,
      `select ip is not null as has_ip, country, city, asn is not null as has_asn, browser, os, device, is_bot, utm_source, utm_medium, utm_campaign, zarsrc, referrer_host, landing_path, language, screen from public.visits where id = '${first.visit.id}'`,
    );
    check('the visit row exists', Boolean(row));
    check('real IP is kept', row?.has_ip === true);
    check('Cloudflare location is kept', Boolean(row?.country) && row?.has_asn === true, `${row?.country ?? '-'} / ${row?.city ?? '-'}`);
    check('utm and zarsrc are split out', row?.utm_source === MARK && row?.utm_medium === 'zalo' && row?.utm_campaign === 'zalo' && row?.zarsrc === '30');
    check('referrer is grouped by host without www', row?.referrer_host === 'facebook.com');
    check('landing path, language and screen are kept', row?.landing_path === '/' && row?.language === 'vi-VN' && row?.screen === '390x844');
    check('a curl agent is marked as a bot', row?.is_bot === true && row?.device === 'bot');
    const events = await sql(token, ref, `select name, props from public.events where visit_id = '${first.visit.id}' order by id`);
    const names = Array.isArray(events.body) ? events.body.map((event) => event.name) : [];
    check('all three events are stored in order', names.join(',') === 'view,enter_room,link_click', names.join(','));
    const click = Array.isArray(events.body) ? events.body.find((event) => event.name === 'link_click') : null;
    check('link click keeps its href', click?.props?.href === 'https://github.com/baodhg');

    started = performance.now();
    const again = await collect(site, { ...first, events: [{ name: 'mode_change', at: Date.now(), props: { mode: 'night' } }] });
    timings.push(performance.now() - started);
    const counts = await one(token, ref, `select (select count(*) from public.visits where id = '${first.visit.id}') as visits, (select count(*) from public.events where visit_id = '${first.visit.id}') as events`);
    check('a later batch of the same visit adds events, not visits', again.status === 204 && Number(counts?.visits) === 1 && Number(counts?.events) === 4);

    const skewed = visitBody(site, {}, [{ name: 'leave', at: 0, props: { dwellMs: 30000, nested: { no: 1 } } }]);
    created.push(skewed.visit.id);
    await collect(site, skewed);
    const leave = await one(token, ref, `select at > now() - interval '5 minutes' as recent, props from public.events where visit_id = '${skewed.visit.id}'`);
    check('a wrong client clock is replaced by server time', leave?.recent === true);
    check('nested props are dropped, flat ones kept', leave?.props?.dwellMs === 30000 && !('nested' in (leave?.props ?? {})));

    console.log('\n-- collect: refusals');
    const evil = await collect(site, visitBody(site), { origin: 'https://evil.example' });
    check('another site is refused 403', evil.status === 403);
    const noOrigin = await collect(site, visitBody(site), { origin: null });
    check('a request without Origin is refused 403', noOrigin.status === 403);
    const localhost = await collect(site, visitBody(site), { origin: 'http://localhost:5173' });
    check('localhost is refused in production', localhost.status === 403);
    const badName = visitBody(site, {}, [{ name: 'drop_tables', at: Date.now() }]);
    check('an unknown event name is refused 400', (await collect(site, badName)).status === 400);
    check('broken JSON is refused 400', (await collect(site, null, { raw: '{not json' })).status === 400);
    check('an empty batch is refused 400', (await collect(site, visitBody(site, {}, []))).status === 400);
    check('a bad visit id is refused 400', (await collect(site, visitBody(site, { id: 'nope' }))).status === 400);
    const many = visitBody(site, {}, Array.from({ length: 51 }, () => ({ name: 'view', at: Date.now() })));
    check('more than 50 events is refused 413', (await collect(site, many)).status === 413);
    const padded = visitBody(site, {}, [{ name: 'view', at: Date.now(), props: { pad: 'x'.repeat(20000) } }]);
    check('a body over 16 KB is refused 413', (await collect(site, padded)).status === 413);
    const leaked = await one(token, ref, `select count(*) as n from public.visits where utm_source = '${MARK}' and id not in (${created.map((id) => `'${id}'`).join(',')})`);
    check('no refused batch left a row behind', Number(leaked?.n) === 0, `${leaked?.n} stray rows`);

    console.log('\n-- public summary');
    const cachedSummary = await fetch(`${API}/v1/analytics/summary`);
    const cachedBody = await cachedSummary.json();
    check('summary answers 200 with open CORS and a 5 minute cache', cachedSummary.status === 200 && cachedSummary.headers.get('access-control-allow-origin') === '*' && cachedSummary.headers.get('cache-control') === 'public, max-age=300');
    const allowedKeys = new Set(['views', 'visitors', 'since', 'countries', 'country']);
    const keys = JSON.stringify(cachedBody).match(/"([a-zA-Z_]+)":/g)?.map((key) => key.slice(1, -2)) ?? [];
    check('summary carries no visitor details', keys.every((key) => allowedKeys.has(key)), [...new Set(keys)].join(','));
    const busted = await fetch(`${API}/v1/analytics/summary?fresh=${randomUUID()}`);
    check('a query string cannot bypass the summary cache', JSON.stringify(await busted.json()) === JSON.stringify(cachedBody));
    const headOnly = await fetch(`${API}/v1/analytics/summary`, { method: 'HEAD' });
    check('HEAD on the summary answers 200', headOnly.status === 200);
    const before = await totals(token, ref);
    const human = visitBody(site);
    created.push(human.visit.id);
    await collect(site, human, { agent: BROWSER_AGENT });
    const after = await totals(token, ref);
    check('a browser visit counts in the totals, bots do not', after.views === before.views + 1, `${before.views} -> ${after.views}`);
    const humanRow = await one(token, ref, `select is_bot, browser, os, device from public.visits where id = '${human.visit.id}'`);
    check('a desktop Chrome visit is read as Chrome on Windows', humanRow?.is_bot === false && humanRow?.browser === 'Chrome' && humanRow?.os === 'Windows' && humanRow?.device === 'desktop');

    console.log('\n-- admin API');
    check('no token answers 401', (await fetch(`${API}/v1/analytics/admin/visits`)).status === 401);
    check('a garbage token answers 401', (await fetch(`${API}/v1/analytics/admin/visits`, { headers: { authorization: 'Bearer a.b.c' } })).status === 401);
    const keysList = await management(token, `/projects/${ref}/api-keys`);
    const publishable = Array.isArray(keysList.body) ? keysList.body.find((key) => key.type === 'publishable' || key.name === 'anon')?.api_key : null;
    check('the public (publishable) key is available', Boolean(publishable));
    const email = `smoke-${randomUUID()}@example.com`;
    const password = randomBytes(24).toString('base64url');
    const createdUser = await fetch(`${supabase}/auth/v1/admin/users`, {
      method: 'POST',
      headers: { ...supabaseKeyHeaders(secret), 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    const userBody = await createdUser.json();
    testUserId = userBody?.id ?? null;
    check('a temporary test user is created', createdUser.ok && Boolean(testUserId));
    const signIn = await fetch(`${supabase}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: publishable ?? '', 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const session = await signIn.json();
    const jwt = session?.access_token ?? '';
    const header = jwt ? JSON.parse(Buffer.from(jwt.split('.')[0], 'base64url').toString()) : {};
    check('the test user gets a real ES256 token from Supabase', signIn.ok && header.alg === 'ES256' && Boolean(header.kid));
    const stranger = await fetch(`${API}/v1/analytics/admin/visits`, { headers: { authorization: `Bearer ${jwt}` } });
    check('a real token of someone who is not the owner answers 403', stranger.status === 403);
    const strangerStats = await fetch(`${API}/v1/analytics/admin/stats`, { headers: { authorization: `Bearer ${jwt}` } });
    check('the same token cannot read stats either (403)', strangerStats.status === 403);
    const tampered = `${jwt.slice(0, -4)}${jwt.slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA'}`;
    check('a token with a broken signature answers 401', (await fetch(`${API}/v1/analytics/admin/visits`, { headers: { authorization: `Bearer ${tampered}` } })).status === 401);
    const [head, payload, signature] = jwt.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), sub: 'someone-else' })).toString('base64url');
    check('a token with an edited payload answers 401', (await fetch(`${API}/v1/analytics/admin/visits`, { headers: { authorization: `Bearer ${head}.${forgedPayload}.${signature}` } })).status === 401);
    const adminPreflight = await fetch(`${API}/v1/analytics/admin/visits`, {
      method: 'OPTIONS',
      headers: { origin: site, 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' },
    });
    check('the site may call the admin API from a browser', adminPreflight.headers.get('access-control-allow-origin') === site);

    console.log('\n-- database seen with the public key');
    const anonHeaders = { apikey: publishable ?? '' };
    for (const table of ['visits', 'events', 'daily_views', 'traffic_sources', 'countries']) {
      const response = await fetch(`${supabase}/rest/v1/${table}?select=*&limit=1`, { headers: anonHeaders });
      const body = await response.json().catch(() => null);
      check(`public key cannot read ${table}`, !response.ok || (Array.isArray(body) && body.length === 0), `HTTP ${response.status}`);
    }
    const rpc = await fetch(`${supabase}/rest/v1/rpc/analytics_summary`, { method: 'POST', headers: { ...anonHeaders, 'content-type': 'application/json' }, body: '{}' });
    check('public key cannot call analytics_summary', !rpc.ok, `HTTP ${rpc.status}`);
    const insert = await fetch(`${supabase}/rest/v1/visits`, {
      method: 'POST',
      headers: { ...anonHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ id: randomUUID(), visitor_id: randomUUID() }),
    });
    check('public key cannot write visits', !insert.ok, `HTTP ${insert.status}`);

    console.log('\n-- FLOW numbers');
    const flow = await fetch(`${API}/v1/flow/summary`);
    const flowBody = await flow.json().catch(() => null);
    check('FLOW summary answers 200 with open CORS and a 10 minute cache', flow.status === 200 && flow.headers.get('access-control-allow-origin') === '*' && flow.headers.get('cache-control') === 'public, max-age=600', `HTTP ${flow.status}`);
    check('FLOW summary has npm weeks and a sync time', Array.isArray(flowBody?.npm?.weeks) && flowBody.npm.weeks.length === 26 && typeof flowBody?.syncedAt === 'string');
    check('FLOW summary has exactly the public fields', JSON.stringify(Object.keys(flowBody ?? {}).sort()) === JSON.stringify(['achievements', 'github', 'npm', 'sources', 'syncedAt', 'usage']));
    check('FLOW summary has every source live', ['npm', 'github', 'usage'].every((source) => flowBody?.sources?.[source] === 'live'), JSON.stringify(flowBody?.sources));
    check('achievements admin answers 401 without a token', (await fetch(`${API}/v1/flow/admin/achievements`)).status === 401);
    check('achievements admin answers 403 to someone who is not the owner', (await fetch(`${API}/v1/flow/admin/achievements`, { headers: { authorization: `Bearer ${jwt}` } })).status === 403);
    for (const table of ['npm_downloads', 'flow_snapshots', 'achievements']) {
      const response = await fetch(`${supabase}/rest/v1/${table}?select=*&limit=1`, { headers: anonHeaders });
      const body = await response.json().catch(() => null);
      check(`public key cannot read ${table}`, !response.ok || (Array.isArray(body) && body.length === 0), `HTTP ${response.status}`);
    }
    const npmRpc = await fetch(`${supabase}/rest/v1/rpc/npm_summary`, { method: 'POST', headers: { ...anonHeaders, 'content-type': 'application/json' }, body: JSON.stringify({ pkg: 'flow-harness' }) });
    check('public key cannot call npm_summary', !npmRpc.ok, `HTTP ${npmRpc.status}`);

    console.log('\n-- abuse');
    const longUrl = visitBody(site, { url: `${site}/?utm_source=${MARK}&click=${'x'.repeat(4000)}` });
    created.push(longUrl.visit.id);
    check('a very long landing URL is kept, not refused', (await collect(site, longUrl)).status === 204);
    const wide = visitBody(site, {}, [{ name: 'view', at: Date.now(), props: { note: '€'.repeat(6000) } }]);
    check('the size limit counts bytes (6000 three-byte chars refused 413)', (await collect(site, wide)).status === 413);
    const nul = visitBody(site, { language: 'vi\u0000VN' }, [{ name: 'view', at: Date.now(), props: { 'k\u0000': 'v\u0000' } }]);
    created.push(nul.visit.id);
    check('NUL characters are stripped instead of failing 500', (await collect(site, nul)).status === 204);
    const burst = [];
    for (let i = 0; i < 70; i++) {
      const body = visitBody(site);
      created.push(body.visit.id);
      burst.push(collect(site, body).then((response) => response.status));
    }
    const statuses = await Promise.all(burst);
    const limited = statuses.filter((status) => status === 429).length;
    check('one address sending 70 batches at once is slowed down (429)', limited > 0, `${limited} of 70 refused`);
    await new Promise((resolve) => setTimeout(resolve, 61_000));

    console.log('\n-- speed');
    for (let i = 0; i < 3; i++) {
      const body = visitBody(site);
      created.push(body.visit.id);
      started = performance.now();
      await collect(site, body);
      timings.push(performance.now() - started);
    }
    const sorted = [...timings].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    check('collect answers in under 1.5 s (median)', median < 1500, `median ${Math.round(median)} ms, max ${Math.round(sorted.at(-1))} ms`);
  } finally {
    console.log('\n-- cleanup');
    if (created.length) await sql(token, ref, `delete from public.visits where id in (${created.map((id) => `'${id}'`).join(',')}) or utm_source = '${MARK}'`);
    const left = await one(token, ref, `select count(*) as n from public.visits where utm_source = '${MARK}'`);
    check('every test visit and its events are removed', Number(left?.n) === 0);
    if (testUserId) {
      const removed = await fetch(`${supabase}/auth/v1/admin/users/${testUserId}`, { method: 'DELETE', headers: supabaseKeyHeaders(secret) });
      check('the temporary test user is deleted', removed.ok);
    }
    const users = await one(token, ref, "select count(*) as n from auth.users where email like 'smoke-%@example.com'");
    check('no test user is left behind', Number(users?.n) === 0);
  }

  const failed = results.filter((result) => !result.pass);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
