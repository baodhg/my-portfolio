import { Hono } from 'hono';
import type { AdminKeys } from '../../auth/admin.ts';
import type { Env } from '../../env.ts';
import type { Api, ApiModule } from '../registry.ts';
import { mountFlowAdmin } from './admin.ts';
import type { FlowStore } from './store.ts';
import { mountFlowSummary } from './summary.ts';

export interface FlowOptions {
  cache?: Cache | null;
  adminKeys?: AdminKeys;
}

export function flowModule(storeFor: (bindings: Env) => FlowStore, options: FlowOptions = {}): ApiModule {
  return {
    name: 'flow',
    routes() {
      const routes: Api = new Hono();
      mountFlowSummary(routes, storeFor, options.cache === undefined ? caches.default : options.cache);
      mountFlowAdmin(routes, storeFor, options.adminKeys);
      return routes;
    },
  };
}
