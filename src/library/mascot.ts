export type Face = 'idle' | 'happy' | 'wow' | 'focus' | 'sleepy' | 'wink';

export interface Probe {
  ground: number | null;
  top: number;
}

export interface Terrain {
  probe(x: number, z: number): Probe;
}

export interface Spot {
  x: number;
  y: number;
  z: number;
}

export interface Place {
  x: number;
  z: number;
}

export type Attention = ({ kind: 'point' } & Place) | ({ kind: 'screen' } & Place) | null;

export interface Leg {
  kind: 'walk' | 'jump';
  from: Spot;
  to: Spot;
  length: number;
  apex: number;
  rising: number;
  seconds: number;
  key?: string;
  hold?: number;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  ground: number;
  yaw: number;
  pitch: number;
  stride: number;
  arms: number;
  squash: number;
  gather: number;
  pressing: string | null;
  face: Face;
}

export interface TypingOptions {
  keys: Record<string, Spot>;
  lines: string[];
  screen: Place;
  watchSeconds: number;
  idleSeconds: number;
}

export interface BrainOptions {
  terrain: Terrain;
  start: Spot;
  roamRadius: number;
  perches?: Place[];
  watchSpots?: Place[];
  typing?: TypingOptions;
  random?: () => number;
}

export interface Brain {
  step(deltaSeconds: number, attention: Attention): Pose;
}

type Mode = 'wander' | 'chase' | 'watch' | 'type';
type Antic = { kind: 'cheer' | 'spin' | 'peek'; elapsed: number; seconds: number };
type Stroke = { label: string; hold: number };

export const CELL = 0.025;
export const GRAVITY = 9.81;
const FLAT = 0.015;
const STEP = 0.012;
const REACH = 0.66;
const MIN_JUMP = 0.05;
const RISE = 0.5;
const DROP = 0.6;
const RUN_UP_CELLS = 2;
const RUN_OUT_CELLS = 2;
const MIN_ARC = 0.07;
const MAX_ARC = 0.6;
const ARC_STEP = 0.02;
const VAULT = 0.22;
const BODY_CLEARANCE = 0.015;
const TROT = 0.34;
const RUN = 0.6;
const TURN_RATE = 14;
const STEP_RATE = 26;
const HOP = 0.007;
const CROUCH_SECONDS = 0.17;
const RUNNING_CROUCH_SECONDS = 0.08;
const LAND_DIP = 0.3;
const KEY_DIP = 0.06;
const PERCH_CHANCE = 0.45;
const LAND_SECONDS = 0.22;
const KEY_CROUCH_SECONDS = 0.05;
const KEY_LAND_SECONDS = 0.06;
const KEY_HOLD = 0.11;
const ENTER_HOLD = 0.2;
const LEAN = 0.3;
const RETARGET = 0.04;
const MAX_CHASE = 1.0;
const ARRIVE = 0.004;
const BLINK_EVERY = 3.4;
const BLINK_SECONDS = 0.13;
const BLINKING = new Set<Face>(['idle', 'focus', 'wow']);
const NEIGHBOURS: [number, number][] = [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]];

const snap = (value: number): number => Math.round(value / CELL) * CELL;
const ease = (amount: number): number => {
  const t = Math.min(1, Math.max(0, amount));
  return t * t * (3 - 2 * t);
};
const apart = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.z - b.z);

export function turnToward(from: number, to: number, amount: number): number {
  const full = Math.PI * 2;
  const delta = ((((to - from) % full) + full + Math.PI) % full) - Math.PI;
  return from + delta * Math.min(1, Math.max(0, amount));
}

function turnGap(from: number, to: number): number {
  return Math.abs(turnToward(from, to, 1) - from);
}

export function standAt(terrain: Terrain, x: number, z: number): number | null {
  const sx = snap(x);
  const sz = snap(z);
  const ground = terrain.probe(sx, sz).ground;
  if (ground === null) return null;
  for (const [dx, dz] of NEIGHBOURS) {
    const near = terrain.probe(sx + dx, sz + dz).ground;
    if (near === null || Math.abs(near - ground) > FLAT) return null;
  }
  return ground;
}

function walkBetween(from: Spot, to: Spot): Leg {
  return { kind: 'walk', from, to, length: apart(from, to), apex: 0, rising: 0, seconds: 0 };
}

export function jumpBetween(from: Spot, to: Spot, apex: number): Leg {
  const rising = Math.sqrt((2 * (apex - from.y)) / GRAVITY);
  const falling = Math.sqrt((2 * (apex - to.y)) / GRAVITY);
  return { kind: 'jump', from, to, length: apart(from, to), apex, rising, seconds: rising + falling };
}

export function jumpHeight(leg: Leg, seconds: number): number {
  return leg.from.y + GRAVITY * leg.rising * seconds - (GRAVITY * seconds * seconds) / 2;
}

function clearingJump(from: Spot, to: Spot, tops: number[]): Leg | null {
  const base = Math.max(from.y, to.y);
  if (tops.some((top) => top > base + VAULT)) return null;
  for (let extra = MIN_ARC; extra <= MAX_ARC; extra += ARC_STEP) {
    const leg = jumpBetween(from, to, base + extra);
    const clears = tops.every((_, index) => {
      const share = (index + 1) / (tops.length + 1);
      const under = Math.max(tops[index - 1] ?? -Infinity, tops[index] ?? -Infinity, tops[index + 1] ?? -Infinity);
      return jumpHeight(leg, share * leg.seconds) >= under + BODY_CLEARANCE;
    });
    if (clears) return leg;
  }
  return null;
}

export function planPath(terrain: Terrain, from: Spot, x: number, z: number): Leg[] {
  const distance = Math.hypot(x - from.x, z - from.z);
  const count = Math.max(1, Math.ceil(distance / CELL));
  const along = (index: number): Place => ({ x: from.x + ((x - from.x) * index) / count, z: from.z + ((z - from.z) * index) / count });
  const legs: Leg[] = [];
  let anchor = from;
  let trail: { spot: Spot; index: number }[] = [{ spot: from, index: 0 }];
  const walked = (to: Spot): void => {
    if (apart(anchor, to) > 1e-6) legs.push(walkBetween(anchor, to));
  };
  let index = 1;
  while (index <= count) {
    const here = along(index);
    const ground = standAt(terrain, here.x, here.z);
    const last = trail[trail.length - 1];
    if (!last) break;
    if (ground !== null && Math.abs(ground - last.spot.y) <= STEP) {
      trail.push({ spot: { x: here.x, y: ground, z: here.z }, index });
      index += 1;
      continue;
    }
    const takeoff = trail[Math.max(0, trail.length - 1 - RUN_UP_CELLS)] ?? last;
    let jump: Leg | null = null;
    let landingIndex = index;
    for (let ahead = index; ahead <= count && !jump; ahead += 1) {
      const there = along(ahead);
      if (apart(there, takeoff.spot) > REACH) break;
      const level = standAt(terrain, there.x, there.z);
      if (level === null || level - takeoff.spot.y > RISE || takeoff.spot.y - level > DROP || apart(there, takeoff.spot) < MIN_JUMP) continue;
      landingIndex = ahead;
      for (let extra = 1; extra <= RUN_OUT_CELLS && ahead + extra <= count; extra += 1) {
        const beyond = along(ahead + extra);
        const beyondLevel = standAt(terrain, beyond.x, beyond.z);
        if (beyondLevel === null || Math.abs(beyondLevel - level) > STEP || apart(beyond, takeoff.spot) > REACH) break;
        landingIndex = ahead + extra;
      }
      const end = along(landingIndex);
      const tops: number[] = [];
      for (let between = takeoff.index + 1; between < landingIndex; between += 1) {
        const point = along(between);
        tops.push(terrain.probe(snap(point.x), snap(point.z)).top);
      }
      jump = clearingJump(takeoff.spot, { x: end.x, y: level, z: end.z }, tops);
      if (!jump) break;
    }
    if (!jump) break;
    walked(takeoff.spot);
    legs.push(jump);
    anchor = jump.to;
    trail = [{ spot: jump.to, index: landingIndex }];
    index = landingIndex + 1;
  }
  const end = trail[trail.length - 1];
  if (end) walked(end.spot);
  return legs;
}

const DETOUR_SIDES = [0.14, -0.14, 0.28, -0.28];
const DETOUR_SHARES = [0.5, 0.25, 0.75];

export function planRoute(terrain: Terrain, from: Spot, x: number, z: number): Leg[] {
  const target: Place = { x, z };
  const short = (legs: Leg[], start: Spot): number => apart(legs.at(-1)?.to ?? start, target);
  const direct = planPath(terrain, from, x, z);
  let best = direct;
  let bestGap = short(direct, from);
  if (bestGap < CELL * 2) return direct;
  const distance = apart(from, target);
  if (distance < CELL * 4) return direct;
  const ahead = { x: (x - from.x) / distance, z: (z - from.z) / distance };
  for (const side of DETOUR_SIDES) {
    for (const share of DETOUR_SHARES) {
      const via: Place = { x: from.x + ahead.x * distance * share - ahead.z * side, z: from.z + ahead.z * distance * share + ahead.x * side };
      const first = planPath(terrain, from, via.x, via.z);
      const corner = first.at(-1)?.to;
      if (!corner || apart(corner, via) > CELL * 2) continue;
      const second = planPath(terrain, corner, x, z);
      const gap = short(second, corner);
      if (gap < bestGap - CELL) {
        best = [...first, ...second];
        bestGap = gap;
      }
      if (gap < CELL * 2) return best;
    }
  }
  return best;
}

function pathLength(legs: Leg[]): number {
  return legs.reduce((total, leg) => total + leg.length, 0);
}

function labelOf(char: string): string {
  return char === ' ' ? 'space' : char;
}

export function createBrain(options: BrainOptions): Brain {
  const { terrain, typing } = options;
  const random = options.random ?? Math.random;
  const perches = options.perches ?? [];
  const watchSpots = options.watchSpots ?? [];
  const home: Place = { x: options.start.x, z: options.start.z };
  const typingPause = (): number => (typing ? typing.idleSeconds * (0.7 + 0.6 * random()) : Infinity);
  let position: Spot = { ...options.start };
  let yaw = 0;
  let legs: Leg[] = [];
  let legSeconds = 0;
  let mode: Mode = 'wander';
  let goal: Place | null = null;
  let look: Place | null = null;
  let pause = 0.4;
  let antic: Antic | null = null;
  let phase = 0;
  let recover = 0;
  let recoverFrom = 1;
  let recoverDip = LAND_DIP;
  let crouchFor = CROUCH_SECONDS;
  let running = false;
  let settled = 0;
  let clock = 0;
  let untilTyping = typingPause();
  let strokes: Stroke[] = [];
  let onKey: string | null = null;
  let hold = 0;
  let typed = 0;
  let lineIndex = 0;
  let watchLeft = 0;

  function route(x: number, z: number): Leg[] {
    legSeconds = 0;
    return planRoute(terrain, position, x, z);
  }

  function routeBesideKeyboard(): Leg[] {
    const nearest = [...watchSpots].sort((a, b) => apart(a, position) - apart(b, position));
    for (const spot of nearest) {
      const path = route(spot.x, spot.z);
      if (apart(path.at(-1)?.to ?? position, spot) < CELL * 2) return path;
    }
    return [];
  }

  function attend(attention: Attention): void {
    if (attention?.kind === 'point') {
      const dx = attention.x - position.x;
      const dz = attention.z - position.z;
      const far = Math.hypot(dx, dz);
      const scale = far > MAX_CHASE ? MAX_CHASE / far : 1;
      const target: Place = { x: position.x + dx * scale, z: position.z + dz * scale };
      if (mode !== 'chase' || !goal || apart(goal, target) > RETARGET) {
        goal = target;
        legs = route(target.x, target.z);
      }
      mode = 'chase';
      antic = null;
      strokes = [];
      watchLeft = 0;
      return;
    }
    if (mode === 'type' || (mode === 'watch' && watchLeft > 0)) return;
    if (attention?.kind === 'screen') {
      look = { x: attention.x, z: attention.z };
      if (mode === 'watch') return;
      mode = 'watch';
      antic = null;
      legs = routeBesideKeyboard();
      return;
    }
    if (mode !== 'wander') {
      mode = 'wander';
      goal = null;
      pause = 0.25;
      untilTyping = typingPause();
    }
  }

  function startTyping(): void {
    if (!typing || typing.lines.length === 0) return;
    const line = typing.lines[lineIndex % typing.lines.length] ?? '';
    lineIndex += 1;
    strokes = typed > 0 ? [{ label: 'back', hold: 0.45 + typed * 0.05 }] : [];
    for (const char of line) strokes.push({ label: labelOf(char), hold: KEY_HOLD });
    strokes.push({ label: 'enter', hold: ENTER_HOLD });
    mode = 'type';
    antic = null;
    legs = routeBesideKeyboard();
  }

  function stopTyping(): void {
    mode = 'wander';
    strokes = [];
    pause = 0.2;
    untilTyping = typingPause();
  }

  function nextStroke(): void {
    if (!typing) return stopTyping();
    const stroke = strokes.shift();
    if (!stroke) {
      mode = 'watch';
      look = typing.screen;
      watchLeft = typing.watchSeconds;
      settled = 0;
      legs = routeBesideKeyboard();
      return;
    }
    const target = typing.keys[stroke.label];
    if (!target) return;
    const reach = apart(position, target);
    if (reach > REACH) return stopTyping();
    const lift = onKey === null ? 0.07 : 0.03 + reach * 0.1;
    legSeconds = 0;
    legs = [{ ...jumpBetween(position, target, Math.max(position.y, target.y) + lift), key: stroke.label, hold: stroke.hold }];
  }

  function explore(): void {
    const roll = random();
    if (roll < 0.3) {
      const kind = roll < 0.12 ? 'cheer' : roll < 0.21 ? 'spin' : 'peek';
      antic = { kind, elapsed: 0, seconds: kind === 'cheer' ? 0.72 : kind === 'spin' ? 0.5 : 0.8 };
      return;
    }
    const perch = perches.length > 0 && random() < PERCH_CHANCE ? perches[Math.floor(random() * perches.length)] : undefined;
    const angle = random() * Math.PI * 2;
    const reach = perch ? random() * 0.1 : Math.sqrt(random()) * options.roamRadius;
    const centre = perch ?? home;
    const path = route(centre.x + Math.sin(angle) * reach, centre.z + Math.cos(angle) * reach);
    if (pathLength(path) > 0.1) legs = path;
    else pause = 0.04;
  }

  return {
    step(deltaSeconds, attention) {
      clock += deltaSeconds;
      const airborne = legs[0]?.kind === 'jump' && legSeconds > 0;
      if (!airborne) attend(attention);
      if (mode === 'wander' && attention === null) untilTyping -= deltaSeconds;
      const pose: Pose = { x: position.x, y: position.y, z: position.z, ground: position.y, yaw, pitch: 0, stride: 0, arms: 0, squash: 1, gather: 0, pressing: null, face: 'idle' };
      let lift = 0;
      const leg = legs[0];
      if (leg) settled = 0;
      const landed = recover > 0 ? ease(recover / recoverFrom) : 0;
      if (recover > 0) recover -= deltaSeconds;
      if (leg?.kind === 'jump' && legSeconds === 0 && landed > 0.35) {
        pose.face = mode === 'type' ? 'focus' : 'happy';
      } else if (leg?.kind === 'walk') {
        onKey = null;
        const dx = leg.to.x - position.x;
        const dz = leg.to.z - position.z;
        const remaining = Math.hypot(dx, dz);
        const heading = remaining > 1e-6 ? Math.atan2(dx, dz) : yaw;
        yaw = turnToward(yaw, heading, deltaSeconds * TURN_RATE);
        const speed = mode === 'wander' ? TROT : RUN;
        const travel = turnGap(yaw, heading) < 1.1 ? Math.min(remaining, speed * deltaSeconds) : 0;
        if (remaining - travel <= ARRIVE) {
          position = { ...leg.to };
          legs.shift();
        } else {
          const left = remaining - travel;
          const share = leg.length > 0 ? left / leg.length : 0;
          position = { x: leg.to.x - (dx / remaining) * left, y: leg.to.y + (leg.from.y - leg.to.y) * Math.min(1, share), z: leg.to.z - (dz / remaining) * left };
        }
        phase += deltaSeconds * STEP_RATE * (speed / TROT) ** 0.5;
        lift = Math.abs(Math.sin(phase)) * HOP;
        pose.stride = Math.sin(phase);
        pose.arms = 0.25 * Math.sin(phase);
        pose.pitch = mode === 'wander' ? 0.08 : 0.16;
        pose.face = mode === 'chase' ? 'wow' : mode === 'wander' ? 'idle' : 'focus';
        pose.x = position.x;
        pose.z = position.z;
        pose.ground = position.y;
      } else if (leg?.kind === 'jump') {
        const quick = leg.key !== undefined && onKey !== null;
        if (legSeconds === 0) crouchFor = quick ? KEY_CROUCH_SECONDS : running ? RUNNING_CROUCH_SECONDS : CROUCH_SECONDS;
        const crouch = crouchFor;
        legSeconds += deltaSeconds;
        const heading = leg.length > 1e-6 ? Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z) : yaw;
        const facing = leg.key && typing ? Math.atan2(typing.screen.x - position.x, typing.screen.z - position.z) : heading;
        yaw = turnToward(yaw, facing, deltaSeconds * TURN_RATE * (leg.key ? 0.5 : 1.5));
        const flown = legSeconds - crouch;
        if (flown < 0) {
          pose.squash = 1 - (leg.key ? KEY_DIP : 0.34) * ease(legSeconds / crouch);
          pose.pitch = quick ? 0 : 0.12;
          pose.face = 'focus';
        } else if (flown >= leg.seconds) {
          position = { ...leg.to };
          legs.shift();
          legSeconds = 0;
          recover = recoverFrom = leg.key ? KEY_LAND_SECONDS : LAND_SECONDS;
          recoverDip = leg.key ? KEY_DIP : LAND_DIP;
          onKey = leg.key ?? null;
          hold = leg.hold ?? 0;
          if (leg.key) typed = leg.key === 'back' || leg.key === 'enter' ? 0 : typed + 1;
          pose.x = position.x;
          pose.z = position.z;
          pose.ground = position.y;
        } else {
          onKey = null;
          const share = flown / leg.seconds;
          pose.x = leg.from.x + (leg.to.x - leg.from.x) * share;
          pose.z = leg.from.z + (leg.to.z - leg.from.z) * share;
          pose.ground = share < 0.5 ? leg.from.y : leg.to.y;
          lift = jumpHeight(leg, flown) - pose.ground;
          const climbing = GRAVITY * (leg.rising - flown);
          const forward = Math.max(0.3, leg.length / leg.seconds);
          pose.squash = leg.key ? 1 : 1.06 + 0.1 * Math.min(1, Math.abs(climbing) / 2);
          pose.pitch = leg.key ? 0 : -0.45 * Math.atan2(climbing, forward);
          pose.stride = leg.key ? 0 : 0.7;
          pose.arms = leg.key ? 0 : 1;
          pose.face = leg.key ? 'focus' : 'wow';
        }
      } else if (mode === 'type') {
        if (typing) yaw = turnToward(yaw, Math.atan2(typing.screen.x - position.x, typing.screen.z - position.z), deltaSeconds * TURN_RATE * 0.5);
        if (hold > 0) hold -= deltaSeconds;
        else nextStroke();
        pose.face = 'focus';
      } else if (mode === 'chase') {
        if (goal) yaw = turnToward(yaw, Math.atan2(goal.x - position.x, goal.z - position.z), deltaSeconds * TURN_RATE);
        lift = Math.abs(Math.sin(clock * 13)) * 0.009;
        pose.arms = 0.7;
        pose.face = 'happy';
      } else if (mode === 'watch') {
        if (look) yaw = turnToward(yaw, Math.atan2(look.x - position.x, look.z - position.z), deltaSeconds * TURN_RATE);
        settled += deltaSeconds;
        const amount = ease(settled / 0.35);
        pose.pitch = -LEAN * amount;
        lift = 0.0012 * (1 + Math.sin(clock * 2.2)) * amount;
        pose.face = clock % 5.2 < 0.9 ? 'wow' : 'focus';
        if (watchLeft > 0) {
          watchLeft -= deltaSeconds;
          if (watchLeft <= 0) {
            mode = 'wander';
            antic = { kind: 'cheer', elapsed: 0, seconds: 1.08 };
            untilTyping = typingPause();
          }
        }
      } else if (antic) {
        antic.elapsed += deltaSeconds;
        const share = antic.elapsed / antic.seconds;
        if (antic.kind === 'cheer') {
          lift = Math.abs(Math.sin((antic.elapsed / 0.36) * Math.PI)) * 0.024;
          pose.arms = 1;
          pose.face = 'happy';
        } else if (antic.kind === 'spin') {
          yaw += (deltaSeconds / antic.seconds) * Math.PI * 2;
          lift = Math.sin(Math.min(1, share) * Math.PI) * 0.012;
          pose.arms = 0.6;
          pose.face = 'wink';
        } else {
          pose.pitch = -0.22 * Math.sin(Math.min(1, share) * Math.PI);
          yaw += Math.cos(share * Math.PI * 2) * deltaSeconds * 3.4;
          pose.face = 'wow';
        }
        if (share >= 1) {
          antic = null;
          pause = 0.1 + random() * 0.35;
        }
      } else {
        pause -= deltaSeconds;
        if (untilTyping <= 0 && typing) startTyping();
        else if (pause <= 0) explore();
        if (legs.length === 0 && !antic && pause <= 0 && mode === 'wander') pause = 0.04;
      }
      if (legs.length === 0 && leg?.kind === 'walk' && mode === 'wander') pause = 0.08 + random() * 0.4;
      pose.squash *= 1 - recoverDip * landed;
      running = leg?.kind === 'walk';
      const keyed = onKey !== null || legs[0]?.key !== undefined;
      pose.gather = keyed ? 1 : 0;
      pose.pressing = onKey;
      pose.yaw = yaw;
      pose.y = pose.ground + lift;
      if (BLINKING.has(pose.face) && clock % BLINK_EVERY > BLINK_EVERY - BLINK_SECONDS) pose.face = 'sleepy';
      return pose;
    },
  };
}
