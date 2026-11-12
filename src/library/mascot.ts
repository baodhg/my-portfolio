export type Face = 'idle' | 'happy' | 'wow' | 'focus' | 'sleepy' | 'wink';
export type Point = [number, number];

export type Beat =
  | { kind: 'go'; to: Point }
  | { kind: 'watch'; at: Point; seconds: number; face: Face }
  | { kind: 'cheer'; seconds: number; face: Face }
  | { kind: 'rest'; seconds: number; face: Face };

export interface Pose {
  x: number;
  z: number;
  yaw: number;
  lift: number;
  pitch: number;
  stride: number;
  arms: number;
  face: Face;
}

interface Segment {
  beat: Beat;
  start: number;
  seconds: number;
  from: Point;
  to: Point;
  yawFrom: number;
  yawTo: number;
}

export interface Routine {
  seconds: number;
  segments: Segment[];
}

const SPEED = 0.16;
const TURN_SECONDS = 0.28;
const STEPS_PER_SECOND = 5.5;
const HOP = 0.007;
const CHEER_HOP = 0.022;
const CHEER_SECONDS = 0.42;
const LEAN = 0.3;
const SETTLE_SECONDS = 0.35;
const BLINK_EVERY = 3.4;
const BLINK_SECONDS = 0.13;
const BLINKING = new Set<Face>(['idle', 'focus', 'wow']);

const ease = (amount: number): number => {
  const t = Math.min(1, Math.max(0, amount));
  return t * t * (3 - 2 * t);
};

export function turnToward(from: number, to: number, amount: number): number {
  const full = Math.PI * 2;
  const delta = ((((to - from) % full) + full + Math.PI) % full) - Math.PI;
  return from + delta * amount;
}

function heading(from: Point, to: Point, fallback: number): number {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  return Math.hypot(dx, dz) < 1e-6 ? fallback : Math.atan2(dx, dz);
}

export function planRoutine(beats: Beat[]): Routine {
  let at: Point = [0, 0];
  for (const beat of beats) if (beat.kind === 'go') at = beat.to;
  let yaw = 0;
  let start = 0;
  const segments: Segment[] = [];
  for (const beat of beats) {
    const to = beat.kind === 'go' ? beat.to : at;
    const yawTo = beat.kind === 'go' ? heading(at, to, yaw) : beat.kind === 'watch' ? heading(at, beat.at, yaw) : yaw;
    const seconds = beat.kind === 'go' ? Math.hypot(to[0] - at[0], to[1] - at[1]) / SPEED + TURN_SECONDS : beat.seconds;
    segments.push({ beat, start, seconds, from: at, to, yawFrom: yaw, yawTo });
    start += seconds;
    at = to;
    yaw = yawTo;
  }
  const first = segments[0];
  if (!first) throw new Error('A mascot routine needs at least one beat.');
  first.yawFrom = yaw;
  return { seconds: start, segments };
}

export function isBlinking(seconds: number): boolean {
  return seconds % BLINK_EVERY > BLINK_EVERY - BLINK_SECONDS;
}

export function poseAt(routine: Routine, seconds: number): Pose {
  const local = ((seconds % routine.seconds) + routine.seconds) % routine.seconds;
  const segment = routine.segments.find((entry) => local < entry.start + entry.seconds) ?? routine.segments.at(-1);
  if (!segment) throw new Error('A mascot routine needs at least one beat.');
  const elapsed = local - segment.start;
  const yaw = turnToward(segment.yawFrom, segment.yawTo, ease(elapsed / TURN_SECONDS));
  const pose: Pose = { x: segment.to[0], z: segment.to[1], yaw, lift: 0, pitch: 0, stride: 0, arms: 0, face: 'idle' };
  const beat = segment.beat;
  if (beat.kind === 'go') {
    const travel = Math.min(1, Math.max(0, (elapsed - TURN_SECONDS) / (segment.seconds - TURN_SECONDS)));
    pose.x = segment.from[0] + (segment.to[0] - segment.from[0]) * travel;
    pose.z = segment.from[1] + (segment.to[1] - segment.from[1]) * travel;
    const phase = elapsed * STEPS_PER_SECOND * Math.PI;
    pose.lift = Math.abs(Math.sin(phase)) * HOP;
    pose.stride = Math.sin(phase);
    pose.pitch = 0.08;
    pose.arms = 0.25 * Math.sin(phase);
  } else {
    const settle = ease(elapsed / SETTLE_SECONDS) * ease((segment.seconds - elapsed) / SETTLE_SECONDS);
    pose.face = beat.face;
    if (beat.kind === 'watch') {
      pose.pitch = -LEAN * settle;
      pose.lift = 0.0012 * Math.sin(elapsed * 2.2) * settle;
    } else if (beat.kind === 'cheer') {
      const phase = (elapsed / CHEER_SECONDS) * Math.PI;
      pose.lift = Math.abs(Math.sin(phase)) * CHEER_HOP * settle;
      pose.arms = settle;
      pose.pitch = -0.1 * settle;
    } else {
      pose.lift = -0.0015 * (0.5 + 0.5 * Math.sin(elapsed * 1.6)) * settle;
    }
  }
  if (BLINKING.has(pose.face) && isBlinking(seconds)) pose.face = 'sleepy';
  return pose;
}
