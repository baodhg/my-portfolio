export interface SupabaseConfig {
  url: string;
  key: string;
}

export type RestCall = (path: string, init?: { body?: unknown; prefer?: string; method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' }) => Promise<Response>;

export const defaultFetch: typeof fetch = (input, init) => fetch(input, init);

export function supabaseHeaders(key: string, extra: Record<string, string> = {}): Headers {
  const headers = new Headers({ apikey: key, 'content-type': 'application/json', ...extra });
  if (key.startsWith('eyJ')) headers.set('authorization', `Bearer ${key}`);
  return headers;
}

export function restClient(config: SupabaseConfig, fetcher: typeof fetch = defaultFetch): RestCall {
  const base = `${config.url.replace(/\/+$/, '')}/rest/v1`;
  return async (path, init = {}) => {
    const response = await fetcher(`${base}/${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: supabaseHeaders(config.key, init.prefer ? { prefer: init.prefer } : {}),
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (!response.ok) throw new Error(`Supabase refused ${path.split('?')[0]}: ${response.status} ${await response.text()}`);
    return response;
  };
}
