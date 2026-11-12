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
  rise: number;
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
  face: Face;
}

export interface BrainOptions {
  terrain: Terrain;
  start: Spot;
  roamRadius: number;
  perches?: Place[];
  watchSpots?: Place[];
  random?: () => number;
}

export interface Brain {
  step(deltaSeconds: number, attention: Attention): Pose;
}

type Mode = 'wander' | 'chase' | 'watch';
type Antic = { kind: 'cheer' | 'spin' | 'peek'; elapsed: number; seconds: number };

export const CELL = 0.025;
const FLAT = 0.015;
const STEP = 0.012;
const REACH = 0.62;
const MIN_JUMP = 0.05;
const RISE = 0.32;
const DROP = 0.45;
const CLEARANCE = 0.09;
const TROT = 0.34;
const RUN = 0.6;
const TURN_RATE = 14;
const STEP_RATE = 26;
const HOP = 0.007;
const CROUCH_SECONDS = 0.1;
const LAND_SECONDS = 0.16;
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

function legBetween(kind: Leg['kind'], from: Spot, to: Spot, rise: number): Leg {
  return { kind, from, to, length: Math.hypot(to.x - from.x, to.z - from.z), rise };
}

export function planPath(terrain: Terrain, from: Spot, x: number, z: number): Leg[] {
  const distance = Math.hypot(x - from.x, z - from.z);
  const count = Math.max(1, Math.ceil(distance / CELL));
  const along = (index: number): Place => ({ x: from.x + ((x - from.x) * index) / count, z: from.z + ((z - from.z) * index) / count });
  const legs: Leg[] = [];
  let current = from;
  let anchor = from;
  const walked = (): void => {
    if (Math.hypot(current.x - anchor.x, current.z - anchor.z) > 1e-6) legs.push(legBetween('walk', anchor, current, 0));
  };
  let index = 1;
  while (index <= count) {
    const here = along(index);
    const ground = standAt(terrain, here.x, here.z);
    if (ground !== null && Math.abs(ground - current.y) <= STEP) {
      current = { x: here.x, y: ground, z: here.z };
      index += 1;
      continue;
    }
    let landing: Spot | null = null;
    let landingIndex = index;
    let barrier = -Infinity;
    for (let ahead = index; ahead <= count; ahead += 1) {
      const there = along(ahead);
      const reach = Math.hypot(there.x - current.x, there.z - current.z);
      if (reach > REACH) break;
      const level = standAt(terrain, there.x, there.z);
      const fits = level !== null && level - current.y <= RISE && current.y - level <= DROP;
      if (fits && reach >= MIN_JUMP && barrier <= Math.max(current.y, level) + CLEARANCE) {
        landing = { x: there.x, y: level, z: there.z };
        landingIndex = ahead;
        break;
      }
      barrier = Math.max(barrier, terrain.probe(snap(there.x), snap(there.z)).top);
    }
    if (!landing) break;
    walked();
    const low = Math.min(current.y, landing.y);
    const rise = Math.max(0.07, barrier + 0.05 - low, Math.abs(landing.y - current.y) * 0.35 + 0.07);
    legs.push(legBetween('jump', current, landing, rise));
    current = landing;
    anchor = landing;
    index = landingIndex + 1;
  }
  walked();
  return legs;
}

function pathLength(legs: Leg[]): number {
  return legs.reduce((total, leg) => total + leg.length, 0);
}

function flightSeconds(leg: Leg): number {
  return 0.3 + leg.length * 0.45 + leg.rise * 0.6;
}

export function createBrain(options: BrainOptions): Brain {
  const { terrain } = options;
  const random = options.random ?? Math.random;
  const perches = options.perches ?? [];
  const watchSpots = options.watchSpots ?? [];
  const home: Place = { x: options.start.x, z: options.start.z };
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
  let landing = 0;
  let settled = 0;
  let clock = 0;

  function route(x: number, z: number): Leg[] {
    legSeconds = 0;
    return planPath(terrain, position, x, z);
  }

  function attend(attention: Attention): void {
    if (attention?.kind === 'point') {
      const dx = attention.x - position.x;
      const dz = attention.z - position.z;
      const far = Math.hypot(dx, dz);
      const scale = far > MAX_CHASE ? MAX_CHASE / far : 1;
      const target: Place = { x: position.x + dx * scale, z: position.z + dz * scale };
      if (mode !== 'chase' || !goal || Math.hypot(goal.x - target.x, goal.z - target.z) > RETARGET) {
        goal = target;
        legs = route(target.x, target.z);
      }
      mode = 'chase';
      antic = null;
      return;
    }
    if (attention?.kind === 'screen') {
      look = { x: attention.x, z: attention.z };
      if (mode === 'watch') return;
      mode = 'watch';
      antic = null;
      legs = [];
      const nearest = [...watchSpots].sort((a, b) => Math.hypot(a.x - position.x, a.z - position.z) - Math.hypot(b.x - position.x, b.z - position.z));
      for (const spot of nearest) {
        const path = route(spot.x, spot.z);
        const end = path.at(-1)?.to ?? position;
        if (Math.hypot(end.x - spot.x, end.z - spot.z) < CELL * 2) {
          legs = path;
          break;
        }
      }
      return;
    }
    if (mode !== 'wander') {
      mode = 'wander';
      goal = null;
      pause = 0.25;
    }
  }

  function explore(): void {
    const roll = random();
    if (roll < 0.3) {
      const kind = roll < 0.12 ? 'cheer' : roll < 0.21 ? 'spin' : 'peek';
      antic = { kind, elapsed: 0, seconds: kind === 'cheer' ? 0.72 : kind === 'spin' ? 0.5 : 0.8 };
      return;
    }
    const perch = perches.length > 0 && random() < 0.3 ? perches[Math.floor(random() * perches.length)] : undefined;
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
      const flying = legs[0]?.kind === 'jump' && legSeconds > 0;
      if (!flying) attend(attention);
      const pose: Pose = { x: position.x, y: position.y, z: position.z, ground: position.y, yaw, pitch: 0, stride: 0, arms: 0, squash: 1, face: 'idle' };
      let lift = 0;
      const leg = legs[0];
      if (leg) settled = 0;
      if (leg?.kind === 'walk') {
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
        pose.face = mode === 'chase' ? 'wow' : mode === 'watch' ? 'focus' : 'idle';
        pose.x = position.x;
        pose.z = position.z;
        pose.ground = position.y;
      } else if (leg?.kind === 'jump') {
        legSeconds += deltaSeconds;
        const heading = Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
        yaw = turnToward(yaw, heading, deltaSeconds * TURN_RATE * 1.5);
        const flight = (legSeconds - CROUCH_SECONDS) / flightSeconds(leg);
        if (flight < 0) {
          pose.squash = 1 - 0.3 * (legSeconds / CROUCH_SECONDS);
        } else if (flight >= 1) {
          position = { ...leg.to };
          legs.shift();
          legSeconds = 0;
          landing = LAND_SECONDS;
          pose.x = position.x;
          pose.z = position.z;
          pose.ground = position.y;
        } else {
          pose.x = leg.from.x + (leg.to.x - leg.from.x) * flight;
          pose.z = leg.from.z + (leg.to.z - leg.from.z) * flight;
          pose.ground = flight < 0.5 ? leg.from.y : leg.to.y;
          const height = leg.from.y + (leg.to.y - leg.from.y) * flight + 4 * leg.rise * flight * (1 - flight);
          lift = height - pose.ground;
          pose.squash = 1.14;
          pose.arms = 1;
          pose.pitch = 0.3 * (1 - 2 * flight);
          pose.face = 'wow';
        }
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
      } else if (antic) {
        antic.elapsed += deltaSeconds;
        const share = antic.elapsed / antic.seconds;
        if (antic.kind === 'cheer') {
          lift = Math.abs(Math.sin(share * 2 * Math.PI)) * 0.024;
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
        if (pause <= 0) explore();
        if (legs.length === 0 && !antic && pause <= 0) pause = 0.04;
      }
      if (legs.length === 0 && leg && mode === 'wander') pause = 0.08 + random() * 0.4;
      if (landing > 0) {
        pose.squash *= 1 - 0.25 * (landing / LAND_SECONDS);
        landing -= deltaSeconds;
      }
      pose.yaw = yaw;
      pose.y = pose.ground + lift;
      if (BLINKING.has(pose.face) && clock % BLINK_EVERY > BLINK_EVERY - BLINK_SECONDS) pose.face = 'sleepy';
      return pose;
    },
  };
}
