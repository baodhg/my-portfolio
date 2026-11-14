import view from '../../assets/view.json' with { type: 'json' };

type Point = readonly [number, number, number];
type Tier = 'far' | 'mid' | 'near';

interface Lane {
  from: Point;
  to: Point;
  count: number;
  speed: number;
  tier: Tier;
  halfLength: number;
  halfWidth: number;
  wake: boolean;
  hidden?: readonly [number, number];
}

const EYE = view.eye as unknown as Point;
const BRIDGE_X = view.bridgeX;
const BODY = 0.7;
const ROAD_HEIGHT = view.roadSurface + BODY;
const DECK_HEIGHT = view.deckSurface + BODY;
const QUAY_HEIGHT = view.quaySurface + BODY * 2;
const ROAD_REACH = 900;
const DECK_FROM = -190;
const DECK_TO = 430;
const UNDER_DECK: readonly [number, number] = [680, 712];
const BEHIND_PYLON: readonly [number, number] = [215, 290];
const CAR = { halfLength: 4.2, halfWidth: 1.8, wake: false };
const BOAT = { halfLength: 11, halfWidth: 3.4, wake: true };
const TIERS: readonly Tier[] = ['far', 'mid', 'near'];
const BOAT_PAINT: Point = [0.92, 0.92, 0.9];
const PAINTS: readonly Point[] = [
  [0.86, 0.86, 0.84],
  [0.03, 0.03, 0.035],
  [0.42, 0.44, 0.47],
  [0.5, 0.03, 0.03],
  [0.04, 0.09, 0.3],
  [0.85, 0.6, 0.05],
  [0.75, 0.76, 0.78],
  [0.02, 0.02, 0.025],
];

function road(y: number, index: number): Lane {
  const outbound = y < view.roadCentre;
  const start = outbound ? -ROAD_REACH : ROAD_REACH;
  return { from: [start, y, ROAD_HEIGHT], to: [-start, y, ROAD_HEIGHT], count: 8, speed: 12 + ((index * 5) % 7), tier: 'near', ...CAR, hidden: outbound ? UNDER_DECK : [2 * ROAD_REACH - UNDER_DECK[1], 2 * ROAD_REACH - UNDER_DECK[0]] };
}

function deck(offset: number, away: boolean, index: number): Lane {
  const x = BRIDGE_X + (away ? offset : -offset);
  const from: Point = [x, away ? DECK_FROM : DECK_TO, DECK_HEIGHT];
  const to: Point = [x, away ? DECK_TO : DECK_FROM, DECK_HEIGHT];
  return away ? { from, to, count: 4, speed: 14 + index * 3, tier: 'mid', ...CAR } : { from, to, count: 4, speed: 13 + index * 5, tier: 'mid', ...CAR, hidden: BEHIND_PYLON };
}

function quay(y: number, index: number): Lane {
  const start = index % 2 === 0 ? -ROAD_REACH : ROAD_REACH;
  return { from: [start, y, QUAY_HEIGHT], to: [-start, y, QUAY_HEIGHT], count: 10, speed: 12 + index * 2, tier: 'far', ...CAR };
}

function river(y: number, index: number): Lane {
  const start = index % 2 === 0 ? -ROAD_REACH : ROAD_REACH;
  return { from: [start, y, 1.2], to: [-start, y, 1.2], count: 2, speed: 7 + index * 2, tier: 'far', ...BOAT };
}

export const LANES: readonly Lane[] = [
  ...view.roadLanes.map(road),
  ...view.bridgeLanes.map((offset, index) => deck(offset, true, index)),
  ...view.bridgeLanes.map((offset, index) => deck(offset, false, index)),
  ...view.quayLanes.map(quay),
  ...view.boatLanes.map(river),
];

export const CARS = LANES.reduce((total, lane) => total + lane.count, 0);

export function sightline(point: Point): { longitude: number; latitude: number; distance: number } {
  const x = point[0] - EYE[0];
  const y = point[1] - EYE[1];
  const z = point[2] - EYE[2];
  const ground = Math.hypot(x, y);
  return { longitude: Math.atan2(x, y), latitude: Math.atan2(z, ground), distance: Math.hypot(ground, z) };
}

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export interface Traffic {
  at: Float32Array;
  tone: Float32Array;
  kind: Float32Array;
  update(seconds: number): void;
}

export function createTraffic(): Traffic {
  const at = new Float32Array(CARS * 4);
  const tone = new Float32Array(CARS * 4);
  const kind = new Float32Array(CARS * 2);
  const random = seeded(29);
  const fleet = LANES.flatMap((lane) => {
    const length = Math.hypot(lane.to[0] - lane.from[0], lane.to[1] - lane.from[1]);
    const heading: Point = [(lane.to[0] - lane.from[0]) / length, (lane.to[1] - lane.from[1]) / length, 0];
    return Array.from({ length: lane.count }, (_, slot) => ({
      lane,
      length,
      heading,
      start: ((slot + 0.15 + random() * 0.7) / lane.count) * length,
      paint: lane.wake ? BOAT_PAINT : (PAINTS[Math.floor(random() * PAINTS.length)] ?? BOAT_PAINT),
    }));
  });
  fleet.forEach((car, index) => {
    tone.set(car.paint, index * 4);
    kind.set([TIERS.indexOf(car.lane.tier), car.lane.wake ? 1 : 0], index * 2);
  });

  return {
    at,
    tone,
    kind,
    update(seconds) {
      fleet.forEach((car, index) => {
        const travelled = (car.start + seconds * car.lane.speed) % car.length;
        const centre: Point = [car.lane.from[0] + car.heading[0] * travelled, car.lane.from[1] + car.heading[1] * travelled, car.lane.from[2]];
        const nose: Point = [centre[0] + car.heading[0] * car.lane.halfLength, centre[1] + car.heading[1] * car.lane.halfLength, centre[2]];
        const here = sightline(centre);
        const ahead = sightline(nose);
        const covered = car.lane.hidden !== undefined && travelled > car.lane.hidden[0] && travelled < car.lane.hidden[1];
        at.set([here.longitude, here.latitude, ahead.longitude - here.longitude, ahead.latitude - here.latitude], index * 4);
        tone[index * 4 + 3] = covered ? 0 : car.lane.halfWidth / here.distance;
      });
    },
  };
}
