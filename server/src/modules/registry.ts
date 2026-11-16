import type { Hono } from 'hono';
import type { Env } from '../env.ts';

export type Api = Hono<{ Bindings: Env }>;

export interface ApiModule {
  name: string;
  routes(): Api;
}

export const modules: readonly ApiModule[] = [];
