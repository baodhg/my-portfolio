import {
  AgXToneMapping,
  Box3,
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Object3D } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import type { Mode } from '../scene/manifest.ts';
import { smoothstep, stepToward } from '../scene/transition.ts';
import { cycleHue, hueToRgb, keyAmounts, typingStrokes } from './animation.ts';

export interface LibraryItem {
  id: string;
  title: string;
  group: string;
  glow: boolean;
}

export interface Viewer {
  show(id: string): Promise<void>;
  setMode(mode: Mode): void;
  mode(): Mode;
}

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

const LIBRARY_BASE = `${import.meta.env.BASE_URL}library/`;
const RGB_MATERIALS = new Set(['led_pink', 'led_cyan', 'key_glow', 'legend_lit', 'legend_ink']);
const NIGHT_LEGEND = 1.5;
const LED_INTENSITY = 1.3;
const RGB_PERIOD = 7;
const KEY_WAVE = 0.9;
const KEY_TRAVEL = 0.0024;
const KEY_TILT = (5 * Math.PI) / 180;
const PRESS_DIRECTION = new Vector3(0, -Math.cos(KEY_TILT), -Math.sin(KEY_TILT));
const PRESS_FLASH = 2.5;
const FAN_TURNS_PER_SECOND = 2.2;
const TYPING = typingStrokes('baodhg builds in code ', 0.15);
const TYPING_LOOP = TYPING.length * 0.15 + 1.4;
const TRANSITION_SECONDS = 1.2;
const DAY = { background: new Color('#d3d4d8'), environment: 0.45, sun: 1.5, bloom: 0, threshold: 1 };
const NIGHT = { background: new Color('#08090c'), environment: 0.04, sun: 0.03, bloom: 0.2, threshold: 1 };

const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount;

export async function loadLibrary(): Promise<LibraryItem[]> {
  const response = await fetch(`${LIBRARY_BASE}index.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error('Library models are missing. Run "npm run library" to export them.');
  try {
    return (await response.json()) as LibraryItem[];
  } catch {
    throw new Error('Library models are missing. Run "npm run library" to export them.');
  }
}

function asLight(material: MeshStandardMaterial, offset: number): Light {
  const day = Math.min(material.emissiveIntensity, LED_INTENSITY);
  return { material, offset, day, night: material.name === 'legend_ink' ? NIGHT_LEGEND : day };
}

export function createViewer(canvas: HTMLCanvasElement): Viewer {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = AgXToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const background = DAY.background.clone();
  scene.background = background;
  const fog = new Fog(background, 1, 10);
  fog.color = background;
  scene.fog = fog;
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();

  const camera = new PerspectiveCamera(32, 1, 0.01, 50);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;

  const sun = new DirectionalLight('#fff7ee', DAY.sun);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const spill = new PointLight('#ff2d78', 0, 0, 2);
  scene.add(spill);
  const ground = new Mesh(new CircleGeometry(1, 96), new MeshStandardMaterial({ color: '#b9bbc0', roughness: 0.92 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(1, 1), DAY.bloom, 0.3, DAY.threshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let model: Object3D | null = null;
  let lights: Light[] = [];
  let keys: Key[] = [];
  let rotors: Object3D[] = [];
  let radius = 1;
  let glowing = false;
  let request = 0;

  function clear(): void {
    if (!model) return;
    scene.remove(model);
    model.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.geometry.dispose();
      const materials: unknown[] = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) if (material instanceof MeshStandardMaterial) material.dispose();
    });
    model = null;
    lights = [];
    keys = [];
    rotors = [];
  }

  function prepare(root: Object3D): void {
    const shared = new Map<string, Light>();
    root.traverse((node) => {
      if (node.name.startsWith('pc_case_rotor_')) rotors.push(node);
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
      const material = node.material;
      node.castShadow = material.name !== 'glass_clear';
      node.receiveShadow = true;
      if (material.name === 'glass_clear') {
        const glass = material.clone();
        glass.transparent = true;
        glass.opacity = 0.08;
        glass.roughness = 0.04;
        glass.depthWrite = false;
        node.material = glass;
        return;
      }
      if (!RGB_MATERIALS.has(material.name) || typeof node.parent?.userData.key === 'string') return;
      if (!shared.has(material.uuid)) shared.set(material.uuid, asLight(material, shared.size * 0.21));
    });
    lights = [...shared.values()];
    const bounds = new Box3().setFromObject(root);
    const width = Math.max(bounds.max.x - bounds.min.x, 1e-6);
    root.traverse((node) => {
      const label: unknown = node.userData.key;
      if (typeof label !== 'string') return;
      let legend: Light | null = null;
      for (const child of node.children) {
        if (child instanceof Mesh && child.material instanceof MeshStandardMaterial && child.material.name.startsWith('legend')) {
          const own = child.material.clone();
          own.name = child.material.name;
          child.material = own;
          const centre = new Box3().setFromObject(child).getCenter(new Vector3());
          legend = asLight(own, ((centre.x - bounds.min.x) / width) * KEY_WAVE);
        }
      }
      keys.push({ node, rest: node.position.clone(), label, legend });
    });
  }

  function frame(root: Object3D): void {
    const bounds = new Box3().setFromObject(root);
    const centre = bounds.getCenter(new Vector3());
    radius = bounds.getSize(new Vector3()).length() / 2;
    controls.target.copy(centre);
    camera.position.copy(centre).add(new Vector3(0.62, 0.5, 1).normalize().multiplyScalar(radius * 3.4));
    camera.near = radius * 0.02;
    camera.far = radius * 200;
    camera.updateProjectionMatrix();
    controls.minDistance = radius * 1.2;
    controls.maxDistance = radius * 7;
    controls.update();
    ground.scale.setScalar(radius * 80);
    fog.near = radius * 5;
    fog.far = radius * 22;
    ground.position.set(centre.x, bounds.min.y - radius * 0.0005, centre.z);
    sun.position.copy(centre).add(new Vector3(-1.4, 2.6, 1.2).multiplyScalar(radius));
    sun.target.position.copy(centre);
    const shadow = sun.shadow.camera;
    shadow.left = shadow.bottom = -radius * 1.6;
    shadow.right = shadow.top = radius * 1.6;
    shadow.near = radius * 0.2;
    shadow.far = radius * 8;
    shadow.updateProjectionMatrix();
    spill.position.set(centre.x, bounds.min.y + radius * 0.5, centre.z + radius * 0.4);
  }

  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let mode: Mode = 'day';
  let progress = 0;
  let last = performance.now();
  const colour = new Color();
  renderer.setAnimationLoop((now) => {
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    const seconds = now / 1000;
    progress = stepToward(progress, mode === 'night' ? 1 : 0, delta, TRANSITION_SECONDS);
    const night = smoothstep(progress);
    background.copy(DAY.background).lerp(NIGHT.background, night);
    scene.environmentIntensity = mix(DAY.environment, NIGHT.environment, night);
    sun.intensity = mix(DAY.sun, NIGHT.sun, night);
    bloom.strength = mix(DAY.bloom, NIGHT.bloom, night);
    bloom.enabled = bloom.strength > 0.01;
    bloom.threshold = mix(DAY.threshold, NIGHT.threshold, night);

    for (const light of lights) {
      light.material.emissive.setRGB(...hueToRgb(cycleHue(seconds, light.offset, RGB_PERIOD)));
      light.material.emissiveIntensity = mix(light.day, light.night, night);
    }
    const amounts = keyAmounts(TYPING, TYPING_LOOP, seconds);
    for (const key of keys) {
      const amount = amounts.get(key.label) ?? 0;
      key.node.position.copy(key.rest).addScaledVector(PRESS_DIRECTION, KEY_TRAVEL * amount);
      if (!key.legend) continue;
      key.legend.material.emissive.setRGB(...hueToRgb(cycleHue(seconds, key.legend.offset, RGB_PERIOD)));
      key.legend.material.emissiveIntensity = mix(key.legend.day, key.legend.night, night) * (1 + PRESS_FLASH * amount);
    }
    rotors.forEach((rotor, index) => {
      rotor.rotation.y += delta * Math.PI * 2 * FAN_TURNS_PER_SECOND * (index % 2 === 0 ? 1 : -1.12);
    });
    spill.color.copy(colour.setRGB(...hueToRgb(cycleHue(seconds, 0, RGB_PERIOD))));
    spill.intensity = glowing ? night * 0.3 * radius * radius : 0;

    controls.update();
    composer.render(delta);
  });

  return {
    async show(id) {
      const current = ++request;
      const gltf = await new GLTFLoader().loadAsync(`${LIBRARY_BASE}${id}.glb?t=${Date.now()}`);
      if (current !== request) return;
      clear();
      model = gltf.scene;
      scene.add(model);
      model.updateMatrixWorld(true);
      prepare(model);
      frame(model);
      glowing = lights.length > 0 || keys.length > 0;
    },
    setMode(next) {
      mode = next;
    },
    mode: () => mode,
  };
}
