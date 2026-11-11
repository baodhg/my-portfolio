export interface LightmapWeights {
  day: number;
  night: number;
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function lightmapWeights(mix: number): LightmapWeights {
  const night = clamp01(mix);
  return { day: 1 - night, night };
}

export function stepToward(current: number, target: number, deltaSeconds: number, durationSeconds: number): number {
  const step = deltaSeconds / durationSeconds;
  if (current < target) return Math.min(target, current + step);
  return Math.max(target, current - step);
}

export function smoothstep(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}
