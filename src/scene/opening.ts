export const OPENING_START = 1.2;
export const OPENING_SECONDS = 1.6;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function openingDistance(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 + (OPENING_START - 1) * (1 - easeInOutCubic(clamped));
}

export const TURN_SECONDS = 1.8;
export const TURN_AZIMUTH = 1.3;
export const TURN_AZIMUTH_PORTRAIT = 1.55;
export const TURN_POLAR = 0.1;

export function turnAngle(from: number, to: number, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return from + (to - from) * easeInOutCubic(clamped);
}

export function turnAzimuth(aspect: number): number {
  return aspect < 1 ? TURN_AZIMUTH_PORTRAIT : TURN_AZIMUTH;
}
