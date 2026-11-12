import type { Beat, Point } from '../library/mascot.ts';

export const DESK_SURFACE = 0.734;

const on = (x: number, y: number): Point => [x, -y];

const FRONT_LEFT = on(-0.5, -0.3);
const FRONT_CENTRE = on(0.02, -0.31);
const FRONT_RIGHT = on(0.38, -0.3);
const CORNER = on(0.36, -0.42);
const RETURN = on(0.36, -1.0);
const CURVED_SCREEN = on(0.05, 0.12);
const PORTRAIT_SCREEN = on(-0.75, -0.01);
const LAPTOP_SCREEN = on(0.73, -0.2);
const PC_CASE = on(0.58, -1.32);

export const DESK_ROUTINE: Beat[] = [
  { kind: 'go', to: FRONT_CENTRE },
  { kind: 'watch', at: CURVED_SCREEN, seconds: 4.5, face: 'focus' },
  { kind: 'cheer', seconds: 1.7, face: 'happy' },
  { kind: 'go', to: FRONT_RIGHT },
  { kind: 'go', to: CORNER },
  { kind: 'watch', at: LAPTOP_SCREEN, seconds: 3.5, face: 'focus' },
  { kind: 'rest', seconds: 1.0, face: 'wink' },
  { kind: 'go', to: RETURN },
  { kind: 'watch', at: PC_CASE, seconds: 3.0, face: 'wow' },
  { kind: 'cheer', seconds: 1.3, face: 'happy' },
  { kind: 'go', to: CORNER },
  { kind: 'go', to: FRONT_RIGHT },
  { kind: 'go', to: FRONT_LEFT },
  { kind: 'watch', at: PORTRAIT_SCREEN, seconds: 4.0, face: 'focus' },
  { kind: 'rest', seconds: 2.4, face: 'sleepy' },
];
