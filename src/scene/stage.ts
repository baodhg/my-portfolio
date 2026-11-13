import {
  AgXToneMapping,
  Color,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  PMREMGenerator,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Object3D, Texture } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import type { Attention } from '../library/mascot.ts';
import { createMascot } from '../library/mascotRig.ts';
import type { Mascot } from '../library/mascotRig.ts';
import { clearGlass, createRig } from '../library/rig.ts';
import { frameFor } from './framing.ts';
import { applyBakedLighting } from './lightmapMaterial.ts';
import type { NightMixUniform } from './lightmapMaterial.ts';
import { assetUrl, loadManifest } from './manifest.ts';
import { createProjectors } from './projectors.ts';
import { createTerminal } from './terminal.ts';
import type { Terminal } from './terminal.ts';
import { besideKeyboard, centreOf, createPerchScout, createTerrain, findStart, keyTops } from './terrain.ts';
import { SESSIONS, responseSeconds } from './transcript.ts';
import type { Mode, SceneManifest } from './manifest.ts';
import { smoothstep, stepToward } from './transition.ts';
import { createWeather } from './weather.ts';

const DAY_BACKGROUND = new Color('#c9cacd');
const NIGHT_BACKGROUND = new Color('#07080b');
const TRANSITION_SECONDS = 1.4;
const DAY_ENVIRONMENT = 0.55;
const NIGHT_ENVIRONMENT = 0.08;
const ORBIT_AZIMUTH = Math.PI / 5;
const ORBIT_POLAR_UP = 0.3;
const ORBIT_POLAR_DOWN = 0.12;
const MAX_EMISSIVE = 2.5;
const FOCUS_SECONDS = 1.1;
const POINTER_IDLE_MS = 3000;
const POINTER_SAMPLE_MS = 90;
const MASCOT_ROAM = 0.9;
const TYPING_IDLE_SECONDS = 7;
const MASCOT_MODEL = `${import.meta.env.BASE_URL}library/mascot.glb`;

type LightmapPair = Record<Mode, Texture>;

export interface Stage {
  setMode(mode: Mode): void;
  showProject(id: string | null): void;
  mode(): Mode;
  previewQuality: boolean;
}

async function loadLightmap(loader: EXRLoader, url: string): Promise<Texture> {
  const texture = await loader.loadAsync(url);
  texture.colorSpace = NoColorSpace;
  texture.channel = 1;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.repeat.set(1, -1);
  texture.offset.set(0, 1);
  return texture;
}

async function loadLightmaps(manifest: SceneManifest): Promise<Map<string, LightmapPair>> {
  const loader = new EXRLoader();
  const byObject = new Map<string, LightmapPair>();
  await Promise.all(
    manifest.atlases.map(async (atlas) => {
      const [day, night] = await Promise.all([
        loadLightmap(loader, assetUrl(manifest, atlas.maps.day)),
        loadLightmap(loader, assetUrl(manifest, atlas.maps.night)),
      ]);
      for (const name of atlas.objects) byObject.set(name, { day, night });
    }),
  );
  return byObject;
}

function exportedName(node: Object3D): string {
  const original: unknown = node.userData.name;
  return typeof original === 'string' ? original : node.name;
}

function lightmapsFor(node: Object3D, lightmaps: Map<string, LightmapPair>): LightmapPair {
  for (let current: Object3D | null = node; current; current = current.parent) {
    const maps = lightmaps.get(exportedName(current));
    if (maps) return maps;
  }
  throw new Error(`No lightmap atlas lists the object "${exportedName(node)}"`);
}

function bakedCopy(
  material: unknown,
  maps: LightmapPair,
  nightMix: NightMixUniform,
  copies: Map<string, MeshStandardMaterial>,
): unknown {
  if (!(material instanceof MeshStandardMaterial)) return material;
  const key = `${material.uuid}:${maps.day.uuid}`;
  let copy = copies.get(key);
  if (!copy) {
    if (material.name === 'glass_clear') {
      copy = clearGlass(material);
    } else {
      copy = material.clone();
      copy.emissiveIntensity = Math.min(copy.emissiveIntensity, MAX_EMISSIVE);
      applyBakedLighting(copy, maps.day, maps.night, nightMix);
    }
    copies.set(key, copy);
  }
  return copy;
}

interface Performer {
  mascot: Mascot;
  scout: () => void;
}

async function loadMascot(scene: Scene, room: Object3D, focus: Vector3, terminal: Terminal | null): Promise<Performer | null> {
  const keys: Object3D[] = [];
  const seats: Object3D[] = [];
  room.traverse((node) => {
    if (typeof node.userData.key === 'string') keys.push(node);
    if (exportedName(node).startsWith('chair')) seats.push(node);
  });
  const terrain = createTerrain(room);
  const watchSpots = besideKeyboard(keys);
  const start = findStart(terrain, watchSpots, { x: focus.x, z: focus.z });
  const seat = centreOf(seats);
  if (!start) return null;
  const typing = terminal
    ? { keys: keyTops(keys), lines: SESSIONS.map((session) => session.prompt), screen: terminal.place, watchSeconds: responseSeconds(SESSIONS) + 1, idleSeconds: TYPING_IDLE_SECONDS }
    : undefined;
  try {
    const gltf = await new GLTFLoader().loadAsync(MASCOT_MODEL);
    scene.add(gltf.scene);
    const perches = seat ? [seat] : [];
    const mascot = createMascot(gltf.scene, { terrain, start, roamRadius: MASCOT_ROAM, watchSpots, perches, typing, contactShadow: true });
    return mascot ? { mascot, scout: createPerchScout(terrain, start, MASCOT_ROAM, perches) } : null;
  } catch {
    return null;
  }
}

export async function createStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const manifest = await loadManifest();
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new Scene();
  const background = DAY_BACKGROUND.clone();
  scene.background = background;
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();

  const target = new Vector3(...manifest.camera.target);
  const home = new Vector3(...manifest.camera.position);
  const homeDistance = home.distanceTo(target);
  const camera = new PerspectiveCamera(manifest.camera.verticalFov, 1, 0.1, 200);
  camera.position.copy(home);
  camera.lookAt(target);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.45;
  controls.update();
  const homeAzimuth = controls.getAzimuthalAngle();
  const homePolar = controls.getPolarAngle();
  controls.minAzimuthAngle = homeAzimuth - ORBIT_AZIMUTH;
  controls.maxAzimuthAngle = homeAzimuth + ORBIT_AZIMUTH;
  controls.minPolarAngle = homePolar - ORBIT_POLAR_UP;
  controls.maxPolarAngle = homePolar + ORBIT_POLAR_DOWN;

  const nightMix: NightMixUniform = { value: 0 };
  const [gltf, lightmaps] = await Promise.all([
    new GLTFLoader().loadAsync(assetUrl(manifest, manifest.model)),
    loadLightmaps(manifest),
  ]);
  const copies = new Map<string, MeshStandardMaterial>();
  gltf.scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const maps = lightmapsFor(node, lightmaps);
    const current: unknown = node.material;
    node.material = Array.isArray(current)
      ? current.map((material: unknown) => bakedCopy(material, maps, nightMix, copies))
      : bakedCopy(current, maps, nightMix, copies);
  });
  scene.add(gltf.scene);
  gltf.scene.updateMatrixWorld(true);
  const rig = createRig(gltf.scene, (mesh, material) => {
    const maps = lightmapsFor(mesh, lightmaps);
    const own = material.clone();
    applyBakedLighting(own, maps.day, maps.night, nightMix);
    return own;
  });

  const weather = createWeather(gltf.scene, exportedName, target);
  const terminal = createTerminal(gltf.scene);
  const performer = await loadMascot(scene, gltf.scene, target, terminal);
  const mascot = performer?.mascot ?? null;
  const projectors = await createProjectors(scene, camera, canvas);
  const heldKeys = new Map<string, number>();
  let pressing: string | null = null;
  if (mascot) rig.press(heldKeys);
  const pointer = new Vector2();
  const pointerRay = new Raycaster();
  let pointerMovedAt = -Infinity;
  let pointerSampledAt = -Infinity;
  let attention: Attention = null;
  canvas.addEventListener('pointermove', (event) => {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    pointerMovedAt = performance.now();
  });
  canvas.addEventListener('pointerleave', () => {
    pointerMovedAt = -Infinity;
  });
  function noticePointer(now: number): void {
    if (now - pointerMovedAt > POINTER_IDLE_MS) {
      attention = null;
      return;
    }
    if (now - pointerSampledAt < POINTER_SAMPLE_MS) return;
    pointerSampledAt = now;
    pointerRay.setFromCamera(pointer, camera);
    const hit = pointerRay.intersectObject(gltf.scene, true)[0];
    if (!hit) {
      attention = null;
      return;
    }
    const material: unknown = hit.object instanceof Mesh ? hit.object.material : null;
    const onScreen = material instanceof MeshStandardMaterial && material.name.startsWith('screen_');
    attention = { kind: onScreen ? 'screen' : 'point', x: hit.point.x, z: hit.point.z };
  }

  let baseDistance = homeDistance;
  const viewDirection = home.clone().sub(target).normalize();
  function resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (width === 0 || height === 0) return;
    const aspect = width / height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    const framing = frameFor(aspect, manifest.camera.verticalFov);
    camera.aspect = aspect;
    camera.fov = framing.verticalFov;
    camera.updateProjectionMatrix();
    const distance = homeDistance * framing.distanceFactor;
    baseDistance = distance;
    controls.minDistance = distance * 0.7;
    controls.maxDistance = distance * 1.25;
    const offset = camera.position.clone().sub(target);
    if (offset.lengthSq() > 0) viewDirection.copy(offset).normalize();
    camera.position.copy(viewDirection).multiplyScalar(distance).add(target);
  }
  window.addEventListener('resize', resize);
  resize();

  const focusPoint = target.clone();
  let focusBlend = 0;
  const freeView = new Vector3();
  const focusSeat = new Vector3();
  let mode: Mode = 'day';
  let progress = 0;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    progress = stepToward(progress, mode === 'night' ? 1 : 0, delta, TRANSITION_SECONDS);
    const eased = smoothstep(progress);
    nightMix.value = eased;
    background.copy(DAY_BACKGROUND).lerp(NIGHT_BACKGROUND, eased);
    scene.environmentIntensity = DAY_ENVIRONMENT + (NIGHT_ENVIRONMENT - DAY_ENVIRONMENT) * eased;
    rig.update(now / 1000, delta, eased);
    weather?.update(delta, eased, camera);
    projectors?.update(delta, eased);
    if (mascot) {
      noticePointer(now);
      performer?.scout();
      const show = projectors?.focus();
      const focus: Attention = show ? { kind: 'screen', x: show.x, z: show.z } : attention;
      pressing = mascot.update(delta, eased, focus, rig.keyDepth(pressing)).pressing;
      heldKeys.clear();
      if (pressing) heldKeys.set(pressing, 1);
      terminal?.hold(pressing);
      terminal?.update(delta);
    }
    const showing = projectors?.focus() ?? null;
    if (showing) focusPoint.copy(showing);
    const before = focusBlend;
    focusBlend = stepToward(focusBlend, showing ? 1 : 0, delta, FOCUS_SECONDS);
    if (focusBlend > 0 || before > 0) {
      const amount = smoothstep(focusBlend);
      if (before === 0) freeView.copy(camera.position);
      const seat = projectors?.viewpoint();
      if (seat) focusSeat.copy(seat);
      const focusing = focusBlend > 0;
      controls.minAzimuthAngle = focusing ? -Infinity : homeAzimuth - ORBIT_AZIMUTH;
      controls.maxAzimuthAngle = focusing ? Infinity : homeAzimuth + ORBIT_AZIMUTH;
      controls.minPolarAngle = focusing ? 0.2 : homePolar - ORBIT_POLAR_UP;
      controls.maxPolarAngle = focusing ? Math.PI / 2 : homePolar + ORBIT_POLAR_DOWN;
      controls.minDistance = focusing ? 0.6 : baseDistance * 0.7;
      controls.enabled = !focusing;
      controls.target.lerpVectors(target, focusPoint, amount);
      camera.position.lerpVectors(freeView, focusSeat, amount);
    }
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    setMode(next) {
      mode = next;
    },
    mode: () => mode,
    showProject: (id) => projectors?.show(id),
    previewQuality: manifest.preview,
  };
}
