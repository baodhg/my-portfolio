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
import { SHOWCASE_FLOOR, createMascot } from './mascotRig.ts';
import type { Mascot } from './mascotRig.ts';
import { clearGlass, createRig } from './rig.ts';
import type { Rig } from './rig.ts';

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

const LIBRARY_BASE = `${import.meta.env.BASE_URL}library/`;
const MISSING = 'Library models are missing. Run "npm run library" to export them.';
const TRANSITION_SECONDS = 1.2;
const MASCOT_STAGE = 2.2;
const DAY = { background: new Color('#d3d4d8'), environment: 0.45, sun: 1.5, bloom: 0, threshold: 1 };
const NIGHT = { background: new Color('#08090c'), environment: 0.04, sun: 0.03, bloom: 0.2, threshold: 1 };

const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount;

export async function loadLibrary(): Promise<LibraryItem[]> {
  const response = await fetch(`${LIBRARY_BASE}index.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(MISSING);
  try {
    return (await response.json()) as LibraryItem[];
  } catch {
    throw new Error(MISSING);
  }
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
  let rig: Rig | null = null;
  let mascot: Mascot | null = null;
  let radius = 1;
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
    rig = null;
    mascot = null;
  }

  function prepare(root: Object3D): void {
    root.traverse((node) => {
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
      node.receiveShadow = true;
      const pane = node.material.name === 'glass_clear' || node.material.name === 'glass_museum';
      node.castShadow = !pane;
      if (pane) node.material = clearGlass(node.material);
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
    bloom.threshold = mix(DAY.threshold, NIGHT.threshold, night);
    bloom.enabled = bloom.strength > 0.01;
    spill.intensity = 0;
    if (rig) {
      rig.update(seconds, delta, night);
      spill.color.setRGB(...rig.hue(seconds));
      spill.intensity = rig.glowing ? night * 0.3 * radius * radius : 0;
    }
    mascot?.update(delta, night, null);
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
      rig = createRig(model);
      frame(model);
      mascot = createMascot(model, { terrain: SHOWCASE_FLOOR, start: { x: 0, y: 0, z: 0 }, roamRadius: 0.11 });
      if (mascot) {
        camera.position.sub(controls.target).multiplyScalar(MASCOT_STAGE).add(controls.target);
        controls.maxDistance *= MASCOT_STAGE;
      }
    },
    setMode(next) {
      mode = next;
    },
    mode: () => mode,
  };
}
