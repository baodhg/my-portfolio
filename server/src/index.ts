import { createApp } from './app.ts';
import type { Env } from './env.ts';
import { scheduledHandler } from './keepAlive.ts';
import { refreshGithub } from './modules/github/refresh.ts';
import { analyticsStore, githubStore } from './modules/registry.ts';

const app = createApp();

export default {
  fetch: app.fetch,
  scheduled: scheduledHandler({
    keepAlive: analyticsStore,
    github: (bindings) => refreshGithub({ token: bindings.GITHUB_TOKEN, login: bindings.GITHUB_LOGIN ?? 'baodhg', store: githubStore(bindings), aggregate: () => githubStore(bindings).latestAggregate() }),
  }),
} satisfies ExportedHandler<Env>;
