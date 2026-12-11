import type { Hono } from 'hono';
import type { Env } from '../env.ts';
import { analyticsModule } from './analytics/module.ts';
import { supabaseStore, type AnalyticsStore } from './analytics/store.ts';
import { githubModule } from './github/module.ts';
import { refreshGithub } from './github/refresh.ts';
import { githubSupabaseStore, type GithubStore } from './github/store.ts';
import { supabasePictures, type PictureStore } from '../supabase/pictures.ts';
import { flowModule } from './flow/module.ts';
import { flowSupabaseStore, type FlowStore } from './flow/store.ts';

export type Api = Hono<{ Bindings: Env }>;

export interface ApiModule {
  name: string;
  routes(): Api;
}

export function analyticsStore(bindings: Env): AnalyticsStore {
  return supabaseStore({ url: bindings.SUPABASE_URL, key: bindings.SUPABASE_SECRET_KEY });
}

export function roomPictures(bindings: Env): PictureStore {
  return supabasePictures({ url: bindings.SUPABASE_URL, key: bindings.SUPABASE_SECRET_KEY });
}

export function githubStore(bindings: Env): GithubStore {
  return githubSupabaseStore({ url: bindings.SUPABASE_URL, key: bindings.SUPABASE_SECRET_KEY });
}

export function flowStore(bindings: Env): FlowStore {
  return flowSupabaseStore({ url: bindings.SUPABASE_URL, key: bindings.SUPABASE_SECRET_KEY });
}

export const modules: readonly ApiModule[] = [analyticsModule(analyticsStore, { pictures: roomPictures }), githubModule(githubStore, { refresh: (bindings) => refreshGithub({ token: bindings.GITHUB_TOKEN, login: bindings.GITHUB_LOGIN ?? 'baodhg', store: githubStore(bindings), aggregate: () => githubStore(bindings).latestAggregate() }) }), flowModule(flowStore)];
