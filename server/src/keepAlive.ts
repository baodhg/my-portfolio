import type { Env } from './env.ts';

export interface Pingable {
  ping(): Promise<void>;
}

export const KEEP_ALIVE_CRON = '0 3 * * *';
export const GITHUB_CRON = '0 * * * *';

export async function keepAlive(store: Pingable, log: (message: string) => void = console.error): Promise<boolean> {
  try {
    await store.ping();
    return true;
  } catch (error) {
    log(`keep-alive ping failed: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

export interface ScheduledJobs {
  keepAlive: (bindings: Env) => Pingable;
  github: (bindings: Env) => Promise<unknown>;
  flow?: (bindings: Env) => Promise<unknown>;
}

export function scheduledHandler(jobs: ScheduledJobs): ExportedHandlerScheduledHandler<Env> {
  return (controller, bindings, context) => {
    if (controller.cron === GITHUB_CRON) {
      context.waitUntil(jobs.github(bindings));
      if (jobs.flow) context.waitUntil(jobs.flow(bindings));
    }
    else context.waitUntil(keepAlive(jobs.keepAlive(bindings)));
  };
}
