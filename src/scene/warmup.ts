const MAX_PIXEL_RATIO = 2;
const MIN_PIXEL_RATIO = 1;
const RATIO_STEP = 0.125;
const FRAME_BUDGET_MS = 20;
const SLOW_FRAME_MS = 23;
const IGNORED_FRAME_MS = 250;
const WINDOW_FRAMES = 120;
const SLOW_SHARE = 0.75;

export function materialBatches<T>(items: readonly T[], keysOf: (item: T) => readonly string[], size: number): T[][] {
  const seen = new Set<string>();
  const picked: T[] = [];
  for (const item of items) {
    const fresh = keysOf(item).filter((key) => !seen.has(key));
    if (fresh.length === 0) continue;
    for (const key of fresh) seen.add(key);
    picked.push(item);
  }
  const batches: T[][] = [];
  for (let start = 0; start < picked.length; start += size) batches.push(picked.slice(start, start + size));
  return batches;
}

export function firstPixelRatio(deviceRatio: number): number {
  return Math.min(deviceRatio, MAX_PIXEL_RATIO);
}

const onStep = (ratio: number) => Math.floor(ratio / RATIO_STEP + 1e-6) * RATIO_STEP;

export function nextPixelRatio(current: number, frameMs: number): number {
  if (frameMs <= FRAME_BUDGET_MS) return current;
  const affordable = onStep(current * Math.sqrt(FRAME_BUDGET_MS / frameMs));
  const lower = Math.min(affordable, onStep(current - 1e-6));
  return Math.max(MIN_PIXEL_RATIO, Math.min(current, lower));
}

export interface RatioGovernor {
  readonly ratio: number;
  sample(frameMs: number): number | null;
}

export function createRatioGovernor(start: number): RatioGovernor {
  let ratio = start;
  const window: boolean[] = [];
  let slow = 0;
  return {
    get ratio() {
      return ratio;
    },
    sample(frameMs) {
      if (ratio <= MIN_PIXEL_RATIO || frameMs > IGNORED_FRAME_MS) return null;
      const isSlow = frameMs > SLOW_FRAME_MS;
      window.push(isSlow);
      if (isSlow) slow++;
      if (window.length > WINDOW_FRAMES && window.shift()) slow--;
      if (slow < WINDOW_FRAMES * SLOW_SHARE) return null;
      ratio = Math.max(MIN_PIXEL_RATIO, onStep(ratio - 1e-6));
      window.length = 0;
      slow = 0;
      return ratio;
    },
  };
}

export interface SteadyWatch {
  sample(frameMs: number, sinceStartMs: number): boolean;
}

export function createSteadyWatch(options: { frames: number; maxMs: number }): SteadyWatch {
  let smooth = 0;
  return {
    sample(frameMs, sinceStartMs) {
      smooth = frameMs <= SLOW_FRAME_MS ? smooth + 1 : 0;
      return smooth >= options.frames || sinceStartMs >= options.maxMs;
    },
  };
}
