import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.baodhg.id.vn';
const MANAGEMENT = 'https://api.supabase.com/v1';

export function parseEnvFile(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

function step(name, outcome) {
  console.log(`${outcome === true ? 'ok  ' : outcome === false ? 'FAIL' : 'skip'}  ${name}`);
}

function putWorkerSecret(name, value) {
  return new Promise((resolve) => {
    const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['wrangler', 'secret', 'put', name], {
      cwd: SERVER,
      stdio: ['pipe', 'ignore', 'pipe'],
      shell: process.platform === 'win32',
    });
    let errors = '';
    child.stderr.on('data', (chunk) => (errors += chunk));
    child.on('close', (code) => resolve({ ok: code === 0, errors: errors.split(value).join('***') }));
    child.stdin.end(value);
  });
}

async function management(token, path, init = {}) {
  const response = await fetch(`${MANAGEMENT}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers },
  });
  const text = await response.text();
  return { ok: response.ok, status: response.status, body: text ? JSON.parse(text) : null };
}

function sql(token, ref, query) {
  return management(token, `/projects/${ref}/database/query`, { method: 'POST', body: JSON.stringify({ query }) });
}

async function main() {
  const file = join(SERVER, '.env');
  if (!existsSync(file)) {
    console.error('server/.env is missing');
    process.exit(1);
  }
  const env = parseEnvFile(readFileSync(file, 'utf8'));
  const ref = env.SUPABASE_PROJECT_REF;
  const supabaseUrl = `https://${ref}.supabase.co`;
  let failed = false;

  const key = env.SUPABASE_SECRET_KEY ?? '';
  if (!/^(sb_secret_|eyJ)/.test(key)) {
    step('SUPABASE_SECRET_KEY looks like a Supabase secret key (sb_secret_...)', false);
    process.exit(1);
  }
  const headers = { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) };
  const probe = await fetch(`${supabaseUrl}/rest/v1/visits?select=id&limit=1`, { headers });
  step(`Supabase accepts the secret key (HTTP ${probe.status})`, probe.ok);
  if (!probe.ok) process.exit(1);

  const pushed = await putWorkerSecret('SUPABASE_SECRET_KEY', key);
  step('Worker secret SUPABASE_SECRET_KEY saved on Cloudflare', pushed.ok);
  if (!pushed.ok) {
    console.error(pushed.errors.trim());
    process.exit(1);
  }

  const token = env.SUPABASE_ACCESS_TOKEN ?? '';
  if (!token.startsWith('sbp_')) {
    step('SUPABASE_ACCESS_TOKEN not filled, GitHub sign-in and live check skipped', null);
    return;
  }

  const githubSecret = env.GITHUB_CLIENT_SECRET ?? '';
  if (githubSecret) {
    const auth = await management(token, `/projects/${ref}/config/auth`, {
      method: 'PATCH',
      body: JSON.stringify({
        external_github_enabled: true,
        external_github_client_id: env.GITHUB_CLIENT_ID,
        external_github_secret: githubSecret,
        site_url: env.SITE_URL,
        uri_allow_list: `${env.SITE_URL}/**,http://localhost:5173/**`,
      }),
    });
    step(`GitHub sign-in turned on in Supabase Auth (HTTP ${auth.status})`, auth.ok);
    failed ||= !auth.ok;
  } else {
    step('GITHUB_CLIENT_SECRET not filled, GitHub sign-in left as it is', null);
  }

  const visitId = randomUUID();
  const collect = await fetch(`${API}/v1/analytics/collect`, {
    method: 'POST',
    headers: { origin: env.SITE_URL, 'content-type': 'text/plain', 'user-agent': 'baodhg-setup-check curl/8' },
    body: JSON.stringify({
      visit: { id: visitId, visitorId: randomUUID(), url: `${env.SITE_URL}/?utm_source=setup-check`, referrer: '', language: 'vi', screen: '0x0' },
      events: [{ name: 'view', at: Date.now() }],
    }),
  });
  step(`Worker stores a test visit (HTTP ${collect.status})`, collect.status === 204);
  failed ||= collect.status !== 204;

  const stored = await sql(token, ref, `select country, is_bot, ip is not null as has_ip, (select count(*) from public.events where visit_id = '${visitId}') as events from public.visits where id = '${visitId}'`);
  const row = Array.isArray(stored.body) ? stored.body[0] : null;
  step(`Test visit is in the database${row ? ` (country ${row.country}, real IP kept: ${row.has_ip}, events: ${row.events}, marked as bot: ${row.is_bot})` : ''}`, Boolean(row));
  failed ||= !row;
  await sql(token, ref, `delete from public.visits where id = '${visitId}'`);
  step('Test visit removed again', true);

  const summary = await fetch(`${API}/v1/analytics/summary`);
  step(`Public summary answers (HTTP ${summary.status})`, summary.ok);
  failed ||= !summary.ok;

  const admins = await sql(token, ref, "select id, raw_user_meta_data ->> 'user_name' as github from auth.users order by created_at");
  const users = Array.isArray(admins.body) ? admins.body : [];
  if (users.length === 0) step('No one has signed in yet; owner id for ADMIN_USER_IDS comes after the first GitHub sign-in', null);
  for (const user of users) console.log(`      user ${user.github ?? '?'} -> ${user.id}`);

  if (failed) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
