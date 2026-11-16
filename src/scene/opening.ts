export const OPENING_START = 1.2;
export const OPENING_SECONDS = 1.6;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function openingDistance(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 + (OPENING_START - 1) * (1 - easeInOutCubic(clamped));
}
