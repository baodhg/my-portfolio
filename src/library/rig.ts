import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Object3D } from 'three';

import { cycleHue, hueToRgb, keyAmounts, typingStrokes } from './animation.ts';
import type { Rgb } from './animation.ts';

export interface Rig {
  update(seconds: number, deltaSeconds: number, night: number): void;
  hue(seconds: number): Rgb;
  press(held: ReadonlyMap<string, number> | null): void;
  keyDepth(label: string | null): number;
  glowing: boolean;
}

export type OwnMaterial = (mesh: Mesh, material: MeshStandardMaterial) => MeshStandardMaterial;

interface Light {
  material: MeshStandardMaterial;
  offset: number;
  day: number;
  night: number;
}

interface Key {
  node: Object3D;
  rest: Vector3;
  label: string;
  legend: Light | null;
}

const RGB_MATERIALS = new Set(['led_pink', 'led_cyan', 'key_glow', 'legend_lit', 'legend_ink']);
const LED_INTENSITY = 1.3;
const NIGHT_LEGEND = 1.5;
const RGB_PERIOD = 7;
const KEY_WAVE = 0.9;
const KEY_TRAVEL = 0.0024;
const KEY_TILT = (5 * Math.PI) / 180;
const PRESS_DIRECTION = new Vector3(0, -Math.cos(KEY_TILT), -Math.sin(KEY_TILT));
const PRESS_FLASH = 2.5;
const FAN_TURNS_PER_SECOND = 2.2;
const STROKE_SECONDS = 0.15;
const TYPING = typingStrokes('baodhg builds in code ', STROKE_SECONDS);
const TYPING_LOOP = TYPING.length * STROKE_SECONDS + 1.4;
const PRESS_DOWN_RATE = 1 / 0.04;
const PRESS_UP_RATE = 1 / 0.11;

const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount;

function asLight(material: MeshStandardMaterial, offset: number): Light {
  const day = Math.min(material.emissiveIntensity, LED_INTENSITY);
  return { material, offset, day, night: material.name === 'legend_ink' ? NIGHT_LEGEND : day };
}

function cloneOf(_mesh: Mesh, material: MeshStandardMaterial): MeshStandardMaterial {
  const copy = material.clone();
  copy.name = material.name;
  return copy;
}

export function clearGlass(material: MeshStandardMaterial): MeshStandardMaterial {
  const glass = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.08, depthWrite: false });
  glass.name = material.name;
  return glass;
}

export function createRig(root: Object3D, ownMaterial: OwnMaterial = cloneOf): Rig {
  const shared = new Map<string, Light>();
  const rotors: Object3D[] = [];
  const keys: Key[] = [];
  root.traverse((node) => {
    if (node.name.startsWith('pc_case_rotor_')) rotors.push(node);
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    if (!RGB_MATERIALS.has(node.material.name) || typeof node.parent?.userData.key === 'string') return;
    if (!shared.has(node.material.uuid)) shared.set(node.material.uuid, asLight(node.material, shared.size * 0.21));
  });
  const lights = [...shared.values()];
  const bounds = new Box3().setFromObject(root);
  root.traverse((node) => {
    const label: unknown = node.userData.key;
    if (typeof label !== 'string') return;
    let legend: Light | null = null;
    for (const child of node.children) {
      if (child instanceof Mesh && child.material instanceof MeshStandardMaterial && child.material.name.startsWith('legend')) {
        const own = ownMaterial(child, child.material);
        own.name = child.material.name;
        child.material = own;
        const centre = new Box3().setFromObject(child).getCenter(new Vector3());
        legend = asLight(own, ((centre.x - bounds.min.x) * KEY_WAVE) / 0.33);
      }
    }
    keys.push({ node, rest: node.position.clone(), label, legend });
  });

  let held: ReadonlyMap<string, number> | null = null;
  const depths = new Map<string, number>();

  return {
    glowing: lights.length > 0 || keys.length > 0,
    press(next) {
      held = next;
    },
    keyDepth: (label) => (label === null ? 0 : (depths.get(label) ?? 0) * KEY_TRAVEL),
    hue: (seconds) => hueToRgb(cycleHue(seconds, 0, RGB_PERIOD)),
    update(seconds, deltaSeconds, night) {
      for (const light of lights) {
        light.material.emissive.setRGB(...hueToRgb(cycleHue(seconds, light.offset, RGB_PERIOD)));
        light.material.emissiveIntensity = mix(light.day, light.night, night);
      }
      const typed = held ? null : keyAmounts(TYPING, TYPING_LOOP, seconds);
      for (const key of keys) {
        let amount = typed?.get(key.label) ?? 0;
        if (held) {
          const before = depths.get(key.label) ?? 0;
          const wanted = held.get(key.label) ?? 0;
          const rate = wanted > before ? PRESS_DOWN_RATE : PRESS_UP_RATE;
          amount = before + Math.sign(wanted - before) * Math.min(Math.abs(wanted - before), rate * deltaSeconds);
          depths.set(key.label, amount);
        }
        key.node.position.copy(key.rest).addScaledVector(PRESS_DIRECTION, KEY_TRAVEL * amount);
        if (!key.legend) continue;
        key.legend.material.emissive.setRGB(...hueToRgb(cycleHue(seconds, key.legend.offset, RGB_PERIOD)));
        key.legend.material.emissiveIntensity = mix(key.legend.day, key.legend.night, night) * (1 + PRESS_FLASH * amount);
      }
      rotors.forEach((rotor, index) => {
        rotor.rotation.y += deltaSeconds * Math.PI * 2 * FAN_TURNS_PER_SECOND * (index % 2 === 0 ? 1 : -1.12);
      });
    },
  };
}
