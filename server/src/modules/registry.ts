import type { Hono } from 'hono';
import type { Env } from '../env.ts';
import { analyticsModule } from './analytics/module.ts';
import { supabaseStore } from './analytics/store.ts';

export type Api = Hono<{ Bindings: Env }>;

export interface ApiModule {
  name: string;
  routes(): Api;
}

export const modules: readonly ApiModule[] = [
  analyticsModule((bindings) => supabaseStore({ url: bindings.SUPABASE_URL, key: bindings.SUPABASE_SECRET_KEY })),
];
