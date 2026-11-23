import { Hono } from 'hono';
import type { Env } from '../../env.ts';
import type { Api, ApiModule } from '../registry.ts';
import type { GithubStore } from './store.ts';
import { mountIngest } from './ingest.ts';
import { mountGithubSummary } from './summary.ts';

export interface GithubOptions {
  cache?: Cache | null;
  refresh?: (bindings: Env) => Promise<unknown>;
}

export function githubModule(storeFor: (bindings: Env) => GithubStore, options: GithubOptions = {}): ApiModule {
  return {
    name: 'github',
    routes() {
      const routes: Api = new Hono();
      mountGithubSummary(routes, storeFor, options.cache === undefined ? caches.default : options.cache);
      mountIngest(routes, storeFor, options.refresh);
      return routes;
    },
  };
}
