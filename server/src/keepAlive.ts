import type { Env } from './env.ts';

export interface Pingable {
  ping(): Promise<void>;
}

export async function keepAlive(store: Pingable, log: (message: string) => void = console.error): Promise<boolean> {
  try {
    await store.ping();
    return true;
  } catch (error) {
    log(`keep-alive ping failed: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

export function scheduledHandler(storeFor: (bindings: Env) => Pingable): ExportedHandlerScheduledHandler<Env> {
  return (_controller, bindings, context) => {
    context.waitUntil(keepAlive(storeFor(bindings)));
  };
}
