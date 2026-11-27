import { Hono } from 'hono';
import type { AdminKeys } from '../../auth/admin.ts';
import type { Env } from '../../env.ts';
import type { Api, ApiModule } from '../registry.ts';
import { mountAdmin } from './admin.ts';
import { mountCollect } from './collect.ts';
import { mountLive } from './live.ts';
import { mountProfileCard } from './profileCard.ts';
import { mountRoomPicture, type PicturesFor } from './roomPicture.ts';
import type { AnalyticsStore } from './store.ts';
import { mountSummary } from './summary.ts';

export type StoreFor = (bindings: Env) => AnalyticsStore;

export interface AnalyticsOptions {
  cache?: Cache | null;
  adminKeys?: AdminKeys;
  pictures?: PicturesFor;
}

export function analyticsModule(storeFor: StoreFor, options: AnalyticsOptions = {}): ApiModule {
  return {
    name: 'analytics',
    routes() {
      const routes: Api = new Hono();
      mountCollect(routes, storeFor);
      mountSummary(routes, storeFor, options.cache === undefined ? caches.default : options.cache);
      mountProfileCard(routes, storeFor);
      if (options.pictures) mountRoomPicture(routes, storeFor, options.pictures, options.cache === undefined ? caches.default : options.cache);
      mountLive(routes, storeFor, options.cache === undefined ? caches.default : options.cache);
      mountAdmin(routes, storeFor, options.adminKeys);
      return routes;
    },
  };
}
