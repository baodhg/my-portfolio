import { CanvasTexture, CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { Object3D } from 'three';

import { createBrain } from './mascot.ts';
import type { Attention, BrainOptions, Pose, Terrain } from './mascot.ts';

export interface Mascot {
  update(deltaSeconds: number, night: number, attention: Attention, sink?: number): Pose;
}

export interface MascotOptions extends BrainOptions {
  contactShadow?: boolean;
}

const BODY = 'mascot';
const PART = /^mascot_(leg|arm|eye)_/;
const LEG_SWING = 0.55;
const ARM_RAISE = 1.1;
const NIGHT_GLOW = 0.22;
const SHADOW_RADIUS = 0.05;
const SHADOW_OPACITY = 0.38;
const SHADOW_FADE_HEIGHT = 0.12;
const SHOWCASE_RADIUS = 0.13;
const GATHER_RATE = 1 / 0.12;
const GATHERED_SPREAD = 0.2;
const GATHERED_DEPTH = 0.5;

export const SHOWCASE_FLOOR: Terrain = {
  probe: (x, z) => (Math.hypot(x, z) <= SHOWCASE_RADIUS ? { ground: 0, top: 0 } : { ground: null, top: -1 }),
};

function softDisc(): Mesh<CircleGeometry, MeshBasicMaterial> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = fade;
    context.fillRect(0, 0, 64, 64);
  }
  const material = new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false, opacity: SHADOW_OPACITY });
  const disc = new Mesh(new CircleGeometry(SHADOW_RADIUS, 32), material);
  disc.rotation.x = -Math.PI / 2;
  return disc;
}

export function createMascot(root: Object3D, options: MascotOptions): Mascot | null {
  const parts: Object3D[] = [];
  root.traverse((node) => {
    if (node.name === BODY || PART.test(node.name)) parts.push(node);
  });
  if (!parts.some((node) => node.name === BODY)) return null;
  const mover = new Group();
  const tilt = new Group();
  mover.add(tilt);
  root.add(mover);
  for (const part of parts) tilt.add(part);
  const legs = parts.filter((node) => node.name.startsWith('mascot_leg_'));
  const arms = parts.filter((node) => node.name.startsWith('mascot_arm_'));
  const eyes = parts.filter((node) => node.name.startsWith('mascot_eye_'));
  const skins = new Set<MeshStandardMaterial>();
  for (const part of parts) {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.name === 'mascot_body') skins.add(part.material);
  }
  for (const skin of skins) skin.emissive.copy(skin.color);
  const shadow = options.contactShadow ? softDisc() : null;
  if (shadow) root.add(shadow);
  const brain = createBrain(options);
  const stance = legs.map((leg) => leg.position.x);
  let gather = 0;

  return {
    update(deltaSeconds, night, attention, sink = 0) {
      const pose = brain.step(deltaSeconds, attention);
      mover.position.set(pose.x, pose.y - sink, pose.z);
      gather += Math.sign(pose.gather - gather) * Math.min(Math.abs(pose.gather - gather), GATHER_RATE * deltaSeconds);
      mover.rotation.y = pose.yaw;
      tilt.rotation.x = pose.pitch;
      const spread = 1 / Math.sqrt(pose.squash);
      tilt.scale.set(spread, pose.squash, spread);
      for (const skin of skins) skin.emissiveIntensity = NIGHT_GLOW * night;
      if (shadow) {
        shadow.position.set(pose.x, pose.ground + 0.0006, pose.z);
        const fade = Math.max(0, 1 - (pose.y - pose.ground) / SHADOW_FADE_HEIGHT);
        shadow.material.opacity = SHADOW_OPACITY * fade * (1 - 0.6 * night);
      }
      legs.forEach((leg, index) => {
        leg.rotation.x = pose.stride * LEG_SWING * (index % 2 === 0 ? 1 : -1);
        leg.position.x = (stance[index] ?? 0) * (1 - gather * (1 - GATHERED_SPREAD));
        leg.scale.z = 1 - gather * (1 - GATHERED_DEPTH);
      });
      for (const arm of arms) {
        const side = arm.name.endsWith('_l') ? -1 : 1;
        arm.rotation.x = pose.arms * 0.5 * side * (1 - Math.abs(pose.arms));
        arm.rotation.z = Math.max(0, pose.arms) * ARM_RAISE * side;
      }
      for (const eye of eyes) eye.visible = eye.userData.face === pose.face;
      return pose;
    },
  };
}
