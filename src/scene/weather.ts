import { AdditiveBlending, Box3, BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Object3D } from 'three';

export interface Weather {
  update(deltaSeconds: number, night: number): void;
}

const GLASS_NODE = 'window_glass';
const LAMP_MATERIAL = 'lamp_sodium';
const LAMP_COLOR = new Color(1.0, 0.58, 0.22);
const LAMP_GLOW = 2.4;
const DROPS = 1400;
const FALL_SPEED = 5.2;
const DRIFT = 0.9;
const STREAK = 0.11;
const NEAR = 0.12;
const DEPTH = 2.4;
const MARGIN = 0.9;
const CEILING = 3.6;
const RAIN_OPACITY = 0.3;

export function createWeather(room: Object3D, named: (node: Object3D) => string, focus: Vector3): Weather | null {
  const pane = new Box3();
  const lamps = new Set<MeshStandardMaterial>();
  room.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node.material instanceof MeshStandardMaterial && node.material.name === LAMP_MATERIAL) lamps.add(node.material);
    for (let current: Object3D | null = node; current; current = current.parent) {
      if (named(current).startsWith(GLASS_NODE)) pane.expandByObject(node);
    }
  });
  if (pane.isEmpty()) return null;
  for (const lamp of lamps) lamp.emissive.copy(LAMP_COLOR);
  const size = pane.getSize(new Vector3());
  const centre = pane.getCenter(new Vector3());
  const outward = size.x < size.z ? new Vector3(Math.sign(centre.x - focus.x) || 1, 0, 0) : new Vector3(0, 0, Math.sign(centre.z - focus.z) || 1);
  const across = size.x < size.z ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
  const span = Math.max(size.x, size.z) + MARGIN * 2;
  const seeds = new Float32Array(DROPS * 3);
  for (let index = 0; index < DROPS * 3; index += 1) seeds[index] = Math.random();
  const positions = new Float32Array(DROPS * 6);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const material = new LineBasicMaterial({ color: LAMP_COLOR, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  const rain = new LineSegments(geometry, material);
  rain.frustumCulled = false;
  rain.visible = false;
  room.add(rain);
  let clock = 0;

  return {
    update(deltaSeconds, night) {
      for (const lamp of lamps) lamp.emissiveIntensity = LAMP_GLOW * night;
      rain.visible = night > 0.02;
      if (!rain.visible) return;
      material.opacity = RAIN_OPACITY * night;
      clock += deltaSeconds;
      for (let index = 0; index < DROPS; index += 1) {
        const out = NEAR + (seeds[index * 3] ?? 0) * DEPTH;
        const side = ((seeds[index * 3 + 1] ?? 0) - 0.5) * span;
        const fallen = ((seeds[index * 3 + 2] ?? 0) * CEILING + clock * FALL_SPEED * (0.85 + 0.3 * (seeds[index * 3] ?? 0))) % CEILING;
        const height = CEILING - fallen;
        const slip = (fallen / CEILING) * DRIFT * 0.2;
        const x = centre.x + outward.x * out + across.x * (side + slip);
        const z = centre.z + outward.z * out + across.z * (side + slip);
        const offset = index * 6;
        positions[offset] = x;
        positions[offset + 1] = height;
        positions[offset + 2] = z;
        positions[offset + 3] = x - across.x * STREAK * 0.04;
        positions[offset + 4] = height + STREAK;
        positions[offset + 5] = z - across.z * STREAK * 0.04;
      }
      const attribute = geometry.getAttribute('position');
      attribute.needsUpdate = true;
    },
  };
}
