import { createApp } from './app.ts';
import type { Env } from './env.ts';
import { scheduledHandler } from './keepAlive.ts';
import { analyticsStore } from './modules/registry.ts';

const app = createApp();

export default {
  fetch: app.fetch,
  scheduled: scheduledHandler(analyticsStore),
} satisfies ExportedHandler<Env>;
