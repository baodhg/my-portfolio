const MAX_PIXEL_RATIO = 2;
const PIXEL_RATIO_NOTCHES = [2, 1.5, 1];
const FRAME_BUDGET_MS = 22;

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

export function nextPixelRatio(current: number, frameMs: number): number {
  if (frameMs <= FRAME_BUDGET_MS) return current;
  return PIXEL_RATIO_NOTCHES.find((notch) => notch < current) ?? Math.min(current, 1);
}
