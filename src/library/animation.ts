export type Rgb = [number, number, number];

export interface Stroke {
  key: string;
  at: number;
}

const PRESS_DOWN_SECONDS = 0.05;
const PRESS_UP_SECONDS = 0.11;

export function hueToRgb(hue: number): Rgb {
  const h = (((hue % 1) + 1) % 1) * 6;
  const rise = h % 1;
  const fall = 1 - rise;
  const sector = Math.floor(h);
  if (sector === 0) return [1, rise, 0];
  if (sector === 1) return [fall, 1, 0];
  if (sector === 2) return [0, 1, rise];
  if (sector === 3) return [0, fall, 1];
  if (sector === 4) return [rise, 0, 1];
  return [1, 0, fall];
}

export function cycleHue(seconds: number, offset: number, periodSeconds: number): number {
  return (((seconds / periodSeconds + offset) % 1) + 1) % 1;
}

export function pressAmount(secondsSinceDown: number): number {
  if (secondsSinceDown <= 0) return 0;
  if (secondsSinceDown < PRESS_DOWN_SECONDS) return secondsSinceDown / PRESS_DOWN_SECONDS;
  const release = (secondsSinceDown - PRESS_DOWN_SECONDS) / PRESS_UP_SECONDS;
  return release < 1 ? 1 - release : 0;
}

export function typingStrokes(text: string, intervalSeconds: number): Stroke[] {
  return [...text.toLowerCase()].map((char, index) => ({ key: char === ' ' ? 'space' : char, at: index * intervalSeconds }));
}

export function keyAmounts(strokes: Stroke[], loopSeconds: number, seconds: number): Map<string, number> {
  const local = ((seconds % loopSeconds) + loopSeconds) % loopSeconds;
  const amounts = new Map<string, number>();
  for (const stroke of strokes) {
    const amount = pressAmount(local - stroke.at);
    if (amount > (amounts.get(stroke.key) ?? 0)) amounts.set(stroke.key, amount);
  }
  return amounts;
}
