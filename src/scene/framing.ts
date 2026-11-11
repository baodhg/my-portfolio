export interface Framing {
  distanceFactor: number;
  verticalFov: number;
}

export const WIDE_ASPECT = 1.45;
export const MAX_DISTANCE_FACTOR = 1.45;
export const MAX_VERTICAL_FOV = 68;
export const NARROW_SCREEN_TIGHTENING = 0.6;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

export function frameFor(aspect: number, baseVerticalFov: number): Framing {
  const shortfall = Math.max(1, WIDE_ASPECT / aspect) ** NARROW_SCREEN_TIGHTENING;
  const distanceFactor = Math.min(Math.sqrt(shortfall), MAX_DISTANCE_FACTOR);
  const widening = shortfall / distanceFactor;
  const verticalFov = toDegrees(2 * Math.atan(Math.tan(toRadians(baseVerticalFov) / 2) * widening));
  return { distanceFactor, verticalFov: Math.min(verticalFov, MAX_VERTICAL_FOV) };
}
