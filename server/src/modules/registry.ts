import type { Hono } from 'hono';
import type { Env } from '../env.ts';
import { analyticsModule } from './analytics/module.ts';
import { supabaseStore, type AnalyticsStore } from './analytics/store.ts';
import { githubModule } from './github/module.ts';
import { githubSupabaseStore, type GithubStore } from './github/store.ts';

export type Api = Hono<{ Bindings: Env }>;

export interface ApiModule {
  name: string;
  routes(): Api;
}

export function analyticsStore(bindings: Env): AnalyticsStore {
  return supabaseStore({ url: bindings.SUPABASE_URL, key: bindings.SUPABASE_SECRET_KEY });
}

export function githubStore(bindings: Env): GithubStore {
  return githubSupabaseStore({ url: bindings.SUPABASE_URL, key: bindings.SUPABASE_SECRET_KEY });
}

export const modules: readonly ApiModule[] = [analyticsModule(analyticsStore), githubModule(githubStore)];
