import { Group } from 'three';
import type { Object3D } from 'three';

import { planRoutine, poseAt } from './mascot.ts';
import type { Beat } from './mascot.ts';

export interface Mascot {
  update(seconds: number): void;
}

const BODY = 'mascot';
const PART = /^mascot_(leg|arm|eye)_/;
const LEG_SWING = 0.5;
const ARM_RAISE = 1.1;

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

export function createMascot(root: Object3D, beats: Beat[]): Mascot | null {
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

  return {
    update(seconds) {
      const pose = poseAt(routine, seconds);
      mover.position.set(pose.x, pose.lift, pose.z);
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
