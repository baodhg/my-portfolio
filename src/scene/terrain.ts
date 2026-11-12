import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import type { Object3D } from 'three';

import { CELL, standAt } from '../library/mascot.ts';
import type { Place, Probe, Spot, Terrain } from '../library/mascot.ts';

const WALK_MIN = 0.35;
const WALK_MAX = 1.35;
const BARRIER_LIMIT = WALK_MAX + 0.5;
const SKY = 6;
const HEADROOM = 0.075;
const DOWN = new Vector3(0, -1, 0);
const SEARCH_STEP = 0.1;
const SEARCH_REACH = 1.6;
const PERCH_STEP = CELL * 2;
const PERCH_BUCKET = 0.12;
const PERCH_LEVEL = 0.03;
const PERCH_BUDGET = 6;

function isKey(node: Object3D): boolean {
  for (let current: Object3D | null = node; current; current = current.parent) {
    if (typeof current.userData.key === 'string') return true;
  }
  return false;
}

export function keyTops(keys: Object3D[]): Record<string, Spot> {
  const tops: Record<string, Spot> = {};
  const box = new Box3();
  const centre = new Vector3();
  for (const key of keys) {
    const label: unknown = key.userData.key;
    if (typeof label !== 'string') continue;
    box.setFromObject(key).getCenter(centre);
    tops[label] = { x: centre.x, y: box.max.y, z: centre.z };
  }
  return tops;
}

export function createTerrain(root: Object3D): Terrain {
  root.updateMatrixWorld(true);
  const solid = root.clone(true);
  const shell = new MeshBasicMaterial({ side: DoubleSide });
  solid.traverse((node) => {
    if (node instanceof Mesh) node.material = shell;
  });
  solid.updateMatrixWorld(true);
  const raycaster = new Raycaster();
  const origin = new Vector3();
  const normal = new Vector3();
  const cache = new Map<string, Probe>();

  return {
    probe(x, z) {
      const key = `${Math.round(x / CELL)}:${Math.round(z / CELL)}`;
      const known = cache.get(key);
      if (known) return known;
      raycaster.set(origin.set(x, SKY, z), DOWN);
      let inside = 0;
      let above = SKY;
      let top = -Infinity;
      let ground: number | null = null;
      for (const hit of raycaster.intersectObject(solid, true)) {
        const y = hit.point.y;
        if (y < WALK_MIN) break;
        if (top === -Infinity && y <= BARRIER_LIMIT) top = y;
        const facing = hit.face ? normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).y : 0;
        if (facing > 0.5 && y <= WALK_MAX && inside === 0 && above - y >= HEADROOM) {
          if (!isKey(hit.object)) ground = y;
          break;
        }
        if (facing > 0.3) inside += 1;
        else if (facing < -0.3) inside = Math.max(0, inside - 1);
        above = y;
      }
      const probe: Probe = { ground, top };
      cache.set(key, probe);
      return probe;
    },
  };
}

export function createPerchScout(terrain: Terrain, home: Spot, radius: number, found: Place[]): () => void {
  const seen = new Set<string>();
  let x = -radius;
  let z = -radius;
  return () => {
    for (let budget = PERCH_BUDGET; budget > 0 && x <= radius; budget -= 1) {
      const place: Place = { x: home.x + x, z: home.z + z };
      const level = standAt(terrain, place.x, place.z);
      if (level !== null && Math.abs(level - home.y) > PERCH_LEVEL) {
        const bucket = [Math.round(place.x / PERCH_BUCKET), Math.round(place.z / PERCH_BUCKET), Math.round(level / PERCH_LEVEL)].join(':');
        if (!seen.has(bucket)) {
          seen.add(bucket);
          found.push(place);
        }
      }
      z += PERCH_STEP;
      if (z > radius) {
        z = -radius;
        x += PERCH_STEP;
      }
    }
  };
}

export function centreOf(nodes: Object3D[]): Place | null {
  if (nodes.length === 0) return null;
  const box = new Box3();
  for (const node of nodes) box.expandByObject(node);
  const centre = box.getCenter(new Vector3());
  return { x: centre.x, z: centre.z };
}

export function besideKeyboard(keys: Object3D[]): Place[] {
  if (keys.length === 0) return [];
  const box = new Box3();
  for (const key of keys) box.expandByObject(key);
  const centre = box.getCenter(new Vector3());
  const half = box.getSize(new Vector3()).multiplyScalar(0.5);
  return [
    { x: centre.x - half.x - 0.08, z: centre.z },
    { x: centre.x + half.x + 0.08, z: centre.z },
    { x: centre.x, z: centre.z + half.z + 0.07 },
  ];
}

export function findStart(terrain: Terrain, hints: Place[], around: Place): Spot | null {
  for (const hint of hints) {
    const y = standAt(terrain, hint.x, hint.z);
    if (y !== null) return { x: hint.x, y, z: hint.z };
  }
  let best: Spot | null = null;
  let nearest = Infinity;
  for (let dx = -SEARCH_REACH; dx <= SEARCH_REACH; dx += SEARCH_STEP) {
    for (let dz = -SEARCH_REACH; dz <= SEARCH_REACH; dz += SEARCH_STEP) {
      const far = Math.hypot(dx, dz);
      if (far >= nearest) continue;
      const y = standAt(terrain, around.x + dx, around.z + dz);
      if (y === null) continue;
      best = { x: around.x + dx, y, z: around.z + dz };
      nearest = far;
    }
  }
  return best;
}
