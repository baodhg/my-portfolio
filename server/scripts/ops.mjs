import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..');
export const API = 'https://api.baodhg.id.vn';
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

export function loadEnv() {
  const file = join(SERVER, '.env');
  if (!existsSync(file)) throw new Error('server/.env is missing');
  return parseEnvFile(readFileSync(file, 'utf8'));
}

export function supabaseKeyHeaders(key) {
  return { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) };
}

export async function management(token, path, init = {}) {
  const response = await fetch(`${MANAGEMENT}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers },
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { ok: response.ok, status: response.status, body };
}

export function sql(token, ref, query) {
  return management(token, `/projects/${ref}/database/query`, { method: 'POST', body: JSON.stringify({ query }) });
}

export function isMain(url) {
  return Boolean(process.argv[1]) && fileURLToPath(url) === process.argv[1];
}
