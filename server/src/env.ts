export interface AddressLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  ALLOWED_ORIGINS: string;
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  ADMIN_USER_IDS: string;
  COLLECT_LIMIT?: AddressLimiter;
  GITHUB_TOKEN?: string;
  GITHUB_LOGIN?: string;
  STATS_INGEST_TOKEN?: string;
}
