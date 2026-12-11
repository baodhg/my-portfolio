import { DurableObject } from 'cloudflare:workers';

export const GATE_LIMIT = 60;
export const GATE_PERIOD_MS = 60_000;

export interface GateWindow {
  start: number;
  count: number;
}

export function admit(window: GateWindow | null, now: number, limit = GATE_LIMIT, period = GATE_PERIOD_MS): { allowed: boolean; window: GateWindow } {
  const current = window && now - window.start < period ? window : { start: now, count: 0 };
  if (current.count >= limit) return { allowed: false, window: current };
  return { allowed: true, window: { start: current.start, count: current.count + 1 } };
}

export class CollectGate extends DurableObject {
  private window: GateWindow | null = null;

  take(): boolean {
    const result = admit(this.window, Date.now());
    this.window = result.window;
    return result.allowed;
  }
}
