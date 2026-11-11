export function stepToward(current: number, target: number, deltaSeconds: number, durationSeconds: number): number {
  const step = deltaSeconds / durationSeconds;
  if (current < target) return Math.min(target, current + step);
  return Math.max(target, current - step);
}

export function smoothstep(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}
