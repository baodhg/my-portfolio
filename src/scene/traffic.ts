export const CARS = 68;

type Point = readonly [number, number, number];

interface Lane {
  from: Point;
  to: Point;
  cars: number;
  speed: number;
  hidden?: readonly [number, number];
}

const EYE: Point = [60, -230, 118];
const BRIDGE_X = -175;
const ROAD_HEIGHT = 2.8;
const DECK_HEIGHT = 17.9;
const QUAY_HEIGHT = 3.4;
const HALF_LENGTH = 2.3;
const HALF_WIDTH = 1.0;
const UNDER_DECK: readonly [number, number] = [-222, -189];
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

export const LANES: readonly Lane[] = [
  { from: [-900, -53.4, ROAD_HEIGHT], to: [900, -53.4, ROAD_HEIGHT], cars: 8, speed: 13, hidden: UNDER_DECK },
  { from: [-900, -57.4, ROAD_HEIGHT], to: [900, -57.4, ROAD_HEIGHT], cars: 8, speed: 16, hidden: UNDER_DECK },
  { from: [900, -48.6, ROAD_HEIGHT], to: [-900, -48.6, ROAD_HEIGHT], cars: 8, speed: 12, hidden: UNDER_DECK },
  { from: [900, -44.6, ROAD_HEIGHT], to: [-900, -44.6, ROAD_HEIGHT], cars: 8, speed: 15, hidden: UNDER_DECK },
  { from: [BRIDGE_X + 5, -190, DECK_HEIGHT], to: [BRIDGE_X + 5, 430, DECK_HEIGHT], cars: 4, speed: 17 },
  { from: [BRIDGE_X + 8.5, -190, DECK_HEIGHT], to: [BRIDGE_X + 8.5, 430, DECK_HEIGHT], cars: 4, speed: 14 },
  { from: [BRIDGE_X - 5, 430, DECK_HEIGHT], to: [BRIDGE_X - 5, -190, DECK_HEIGHT], cars: 4, speed: 18 },
  { from: [BRIDGE_X - 8.5, 430, DECK_HEIGHT], to: [BRIDGE_X - 8.5, -190, DECK_HEIGHT], cars: 4, speed: 13 },
  { from: [-900, 368.5, QUAY_HEIGHT], to: [900, 368.5, QUAY_HEIGHT], cars: 10, speed: 12 },
  { from: [900, 372, QUAY_HEIGHT], to: [-900, 372, QUAY_HEIGHT], cars: 10, speed: 14 },
];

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
  update(seconds: number): void;
}

export function createTraffic(): Traffic {
  const at = new Float32Array(CARS * 4);
  const tone = new Float32Array(CARS * 4);
  const random = seeded(29);
  const fleet = LANES.flatMap((lane) => {
    const length = Math.hypot(lane.to[0] - lane.from[0], lane.to[1] - lane.from[1]);
    const heading: Point = [(lane.to[0] - lane.from[0]) / length, (lane.to[1] - lane.from[1]) / length, 0];
    return Array.from({ length: lane.cars }, (_, slot) => ({
      lane,
      length,
      heading,
      start: ((slot + 0.15 + random() * 0.7) / lane.cars) * length,
      paint: PAINTS[Math.floor(random() * PAINTS.length)] ?? PAINTS[0]!,
    }));
  });
  fleet.forEach((car, index) => tone.set(car.paint, index * 4));

  return {
    at,
    tone,
    update(seconds) {
      fleet.forEach((car, index) => {
        const travelled = (car.start + seconds * car.lane.speed) % car.length;
        const centre: Point = [car.lane.from[0] + car.heading[0] * travelled, car.lane.from[1] + car.heading[1] * travelled, car.lane.from[2]];
        const nose: Point = [centre[0] + car.heading[0] * HALF_LENGTH, centre[1] + car.heading[1] * HALF_LENGTH, centre[2]];
        const here = sightline(centre);
        const ahead = sightline(nose);
        const covered = car.lane.hidden !== undefined && centre[0] > car.lane.hidden[0] && centre[0] < car.lane.hidden[1];
        at.set([here.longitude, here.latitude, ahead.longitude - here.longitude, ahead.latitude - here.latitude], index * 4);
        tone[index * 4 + 3] = covered ? 0 : HALF_WIDTH / here.distance;
      });
    },
  };
}
