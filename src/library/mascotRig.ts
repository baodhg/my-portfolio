import { CanvasTexture, CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { Object3D } from 'three';

import { planRoutine, poseAt } from './mascot.ts';
import type { Beat } from './mascot.ts';

export interface Mascot {
  update(seconds: number, night: number): void;
}

export interface MascotOptions {
  ground?: number;
  contactShadow?: boolean;
}

const BODY = 'mascot';
const PART = /^mascot_(leg|arm|eye)_/;
const LEG_SWING = 0.5;
const ARM_RAISE = 1.1;
const NIGHT_GLOW = 0.22;
const SHADOW_RADIUS = 0.05;
const SHADOW_OPACITY = 0.38;
const SHADOW_FADE_HEIGHT = 0.03;

function softDisc(): Mesh {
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

export const SHOWCASE: Beat[] = [
  { kind: 'go', to: [0.09, 0.02] },
  { kind: 'watch', at: [0.3, 0.6], seconds: 2.4, face: 'focus' },
  { kind: 'rest', seconds: 0.9, face: 'wow' },
  { kind: 'go', to: [0.02, 0.07] },
  { kind: 'cheer', seconds: 1.7, face: 'happy' },
  { kind: 'go', to: [-0.08, 0.0] },
  { kind: 'rest', seconds: 1.4, face: 'wink' },
  { kind: 'go', to: [-0.02, -0.06] },
  { kind: 'rest', seconds: 2.2, face: 'sleepy' },
  { kind: 'go', to: [0, 0] },
  { kind: 'watch', at: [0, 1], seconds: 1.8, face: 'idle' },
];

export function createMascot(root: Object3D, beats: Beat[], options: MascotOptions = {}): Mascot | null {
  const ground = options.ground ?? 0;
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
  const routine = planRoutine(beats);
  const skins = new Set<MeshStandardMaterial>();
  for (const part of parts) {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.name === 'mascot_body') skins.add(part.material);
  }
  for (const skin of skins) skin.emissive.copy(skin.color);
  const shadow = options.contactShadow ? softDisc() : null;
  if (shadow) root.add(shadow);

  return {
    update(seconds, night) {
      const pose = poseAt(routine, seconds);
      mover.position.set(pose.x, ground + pose.lift, pose.z);
      for (const skin of skins) skin.emissiveIntensity = NIGHT_GLOW * night;
      if (shadow) {
        shadow.position.set(pose.x, ground + 0.0006, pose.z);
        const fade = Math.max(0, 1 - pose.lift / SHADOW_FADE_HEIGHT);
        (shadow.material as MeshBasicMaterial).opacity = SHADOW_OPACITY * fade * (1 - 0.6 * night);
      }
      mover.rotation.y = pose.yaw;
      tilt.rotation.x = pose.pitch;
      legs.forEach((leg, index) => {
        leg.rotation.x = pose.stride * LEG_SWING * (index % 2 === 0 ? 1 : -1);
      });
      for (const arm of arms) {
        const side = arm.name.endsWith('_l') ? -1 : 1;
        arm.rotation.x = pose.arms * 0.5 * side * (1 - Math.abs(pose.arms));
        arm.rotation.z = Math.max(0, pose.arms) * ARM_RAISE * side;
      }
      for (const eye of eyes) eye.visible = eye.userData.face === pose.face;
    },
  };
}
