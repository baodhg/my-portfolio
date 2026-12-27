export interface AddressLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface AddressGate {
  getByName(name: string): { take(): Promise<boolean> };
}

export interface BoundWorker {
  fetch: typeof fetch;
}

export interface Env {
  ALLOWED_ORIGINS: string;
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  ADMIN_USER_IDS: string;
  COLLECT_LIMIT?: AddressLimiter;
  COLLECT_GATE?: AddressGate;
  GITHUB_TOKEN?: string;
  GITHUB_LOGIN?: string;
  STATS_INGEST_TOKEN?: string;
  FLOW_STAT?: BoundWorker;
}
