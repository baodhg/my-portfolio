import { createApp } from './app.ts';
import type { Env } from './env.ts';
import { scheduledHandler } from './keepAlive.ts';
import { refreshGithub } from './modules/github/refresh.ts';
import { refreshFlow } from './modules/flow/refresh.ts';
import { analyticsStore, flowStore, githubStore } from './modules/registry.ts';

export { CollectGate } from './modules/analytics/gate.ts';

const app = createApp();

export default {
  fetch: app.fetch,
  scheduled: scheduledHandler({
    keepAlive: analyticsStore,
    github: (bindings) => refreshGithub({ token: bindings.GITHUB_TOKEN, login: bindings.GITHUB_LOGIN ?? 'baodhg', store: githubStore(bindings), aggregate: () => githubStore(bindings).latestAggregate() }),
    flow: (bindings) => refreshFlow({ store: flowStore(bindings), token: bindings.GITHUB_TOKEN, flowStat: bindings.FLOW_STAT }),
  }),
} satisfies ExportedHandler<Env>;
