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
import { Texture } from 'three';
import type { Material, Object3D } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import type { Attention } from '../library/mascot.ts';
import { blameOn } from '../loading/downloads.ts';
import { createExrPool, type ExrEvents, type ExrPool } from '../loading/exr.ts';
import { browserTraits, freeAfterUpload, lightmapLimit } from '../loading/memoryBudget.ts';
import type { LaterPhase } from '../loading/progress.ts';
import { sceneFileId } from '../loading/sceneDownloads.ts';
import { createMascot } from '../library/mascotRig.ts';
import type { Mascot } from '../library/mascotRig.ts';
import { clearGlass, createRig } from '../library/rig.ts';
import { frameFor } from './framing.ts';
import { applyBakedLighting } from './lightmapMaterial.ts';
import type { NightMixUniform } from './lightmapMaterial.ts';
import { assetUrl, MASCOT_MODEL, MASCOT_MODEL_PATH, PROJECTOR_MODEL_PATH } from './manifest.ts';
import { OPENING_SECONDS, OPENING_START, TURN_POLAR, TURN_SECONDS, openingDistance, turnAngle, turnAzimuth } from './opening.ts';
import { createProjectors } from './projectors.ts';
import type { GithubSummary } from '../github/summary.ts';
import { mountWallTip } from '../ui/wallTip.ts';
import { createGithubScreens } from './github/screens.ts';
import sizes from 'virtual:asset-sizes';
import { createRadio } from '../audio/radio.ts';
import type { LiveFeed } from './macbook/apps.ts';
import { createMacbook } from './macbook/shell.ts';
import { createTerminal } from './terminal.ts';
import type { Terminal } from './terminal.ts';
import { besideKeyboard, centreOf, createPerchScout, createTerrain, findStart, keyTops } from './terrain.ts';
import { HIDDEN_IN_SHOT, type Shot } from './shot.ts';
import { SESSIONS, gitLogSession, responseSeconds } from './transcript.ts';
import type { Mode, SceneManifest } from './manifest.ts';
import { smoothstep, stepToward } from './transition.ts';
import { createRatioGovernor, createSteadyWatch, firstPixelRatio, materialBatches, nextPixelRatio, type RatioGovernor, type SteadyWatch } from './warmup.ts';
import { createWeather } from './weather.ts';

const DAY_BACKGROUND = new Color('#c9cacd');
const NIGHT_BACKGROUND = new Color('#07080b');
const TRANSITION_SECONDS = 1.4;
const STEADY_FRAMES = 30;
const STEADY_MAX_MS = 2000;
const DAY_ENVIRONMENT = 0.55;
const NIGHT_ENVIRONMENT = 0.08;
const ORBIT_LEFT = 0.54;
const ORBIT_RIGHT = 1.55;
const ORBIT_POLAR_UP = 0.3;
const ORBIT_POLAR_DOWN = 0.42;
const MAX_EMISSIVE = 2.5;
const POINTER_IDLE_MS = 3000;
const POINTER_SAMPLE_MS = 90;
const MASCOT_ROAM = 0.9;
const TYPING_IDLE_SECONDS = 7;
const FRAME_SMOOTHING = 0.08;
const MUSEUM_GLARE = 0.04;
const NEAR_PLANE = 0.6;
const PRINT_SHARPNESS = 8;
const COMPILE_LANES = 6;
const WARMUP_FRAMES = 24;
const WARMUP_ROUNDS = 3;

type LightmapPair = Record<Mode, Texture>;

export interface StageReading {
  framesPerSecond: number;
  drawCalls: number;
  triangles: number;
  width: number;
  height: number;
}

export interface StageLoadReport {
  bytes(id: string, loaded: number, total: number | null): void;
  fetched(id: string): void;
  processed(id: string): void;
  step(phase: LaterPhase, done: number, count: number): void;
}

const SILENT_REPORT: StageLoadReport = { bytes() {}, fetched() {}, processed() {}, step() {} };

export interface EnterOptions {
  animate?: boolean;
  hold?: boolean;
}

export interface ShotState {
  typing: boolean;
  pressing: string | null;
  mascot: [number, number, number] | null;
}

export interface Stage {
  prepareOpening(): void;
  enter(options?: EnterOptions): Promise<void>;
  reading(): StageReading;
  objects: number;
  lightmaps: number;
  setMode(mode: Mode, instant?: boolean): void;
  showProject(id: string | null): void;
  repaintProject(id: string): void;
  whenSteady(): Promise<void>;
  focusProjector(animate: boolean): void;
  showGithub(summary: GithubSummary): Promise<void>;
  advance(milliseconds: number, draw?: boolean): ShotState;
  setLiveSource(load: () => Promise<LiveFeed | null>): void;
  sound: { playing(): boolean; toggle(): Promise<void>; onChange(listener: () => void): void };
  onProjectOpen(listener: (id: string) => void): void;
  mode(): Mode;
  previewQuality: boolean;
}

async function loadLightmap(pool: ExrPool, url: string, events: ExrEvents, maxSize: number): Promise<Texture> {
  const texture = await pool.load(url, events, maxSize);
  freeAfterUpload(texture);
  texture.colorSpace = NoColorSpace;
  texture.channel = 1;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.repeat.set(1, -1);
  texture.offset.set(0, 1);
  return texture;
}

function sceneStats(room: Object3D, manifest: SceneManifest, lightmaps: Map<string, LightmapPair>) {
  let objects = 0, vertices = 0, triangles = 0;
  const materials = new Set<string>();
  room.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    objects += 1;
    const position = node.geometry.getAttribute('position');
    vertices += position?.count ?? 0;
    triangles += node.geometry.index ? node.geometry.index.count / 3 : (position?.count ?? 0) / 3;
    for (const material of [node.material].flat()) if (material && typeof material.name === 'string') materials.add(material.name);
  });
  const widths = [...new Set([...lightmaps.values()].flatMap((pair) => [pair.day, pair.night]).map((texture) => (texture.image as { width?: number } | null)?.width ?? 0).filter((value) => value > 0))].sort((a, b) => a - b);
  const bytes = (predicate: (key: string) => boolean) => Object.entries(sizes).filter(([key]) => predicate(key)).reduce((sum, [, value]) => sum + value, 0) / 1e6;
  return {
    objects,
    vertices,
    triangles: Math.round(triangles),
    materials: materials.size,
    atlases: manifest.atlases.length,
    maps: manifest.atlases.length * manifest.modes.length,
    atlasSizes: widths.length ? (widths.length > 1 ? `${widths[0]}² – ${widths[widths.length - 1]}²` : `${widths[0]}²`) : '—',
    exrMB: bytes((key) => key.startsWith('scene/') && key.endsWith('.exr')),
    glbMB: bytes((key) => key === `scene/${manifest.model}`),
    preview: manifest.preview,
  };
}

async function loadLightmaps(manifest: SceneManifest, report: StageLoadReport): Promise<Map<string, LightmapPair>> {
  const pool = createExrPool();
  const maxSize = lightmapLimit(browserTraits());
  const byObject = new Map<string, LightmapPair>();
  const count = manifest.atlases.length * 2;
  let decoded = 0;
  const load = async (file: string) => {
    const id = sceneFileId(file);
    const texture = await blameOn(
      id,
      loadLightmap(
        pool,
        assetUrl(manifest, file),
        {
          bytes: (loaded, total) => report.bytes(id, loaded, total),
          decoding: () => report.fetched(id),
        },
        maxSize,
      ),
    );
    report.processed(id);
    report.step('decode', ++decoded, count);
    return texture;
  };
  try {
    await Promise.all(
      manifest.atlases.map(async (atlas) => {
        const [day, night] = await Promise.all([load(atlas.maps.day), load(atlas.maps.night)]);
        for (const name of atlas.objects) byObject.set(name, { day, night });
      }),
    );
  } finally {
    pool.dispose();
  }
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
    if (material.name === 'glass_clear' || material.name === 'glass_museum') {
      copy = clearGlass(material);
      if (material.name === 'glass_museum') copy.envMapIntensity = MUSEUM_GLARE;
    } else {
      copy = material.clone();
      if (copy.map) copy.map.anisotropy = PRINT_SHARPNESS;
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

function gltfProgress(report: StageLoadReport, id: string): (event: ProgressEvent) => void {
  return (event) => report.bytes(id, event.loaded, event.lengthComputable && event.total > 0 ? event.total : null);
}

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function sceneTextures(root: Object3D, extra: Iterable<Texture>): Texture[] {
  const found = new Set<Texture>(extra);
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const material of materialsOf(node)) {
      for (const value of Object.values(material)) if (value instanceof Texture) found.add(value);
      const uniforms: unknown = (material as { uniforms?: unknown }).uniforms;
      if (uniforms && typeof uniforms === 'object') {
        for (const uniform of Object.values(uniforms)) {
          const value: unknown = (uniform as { value?: unknown } | null)?.value;
          if (value instanceof Texture) found.add(value);
        }
      }
    }
  });
  return [...found];
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function uploadTextures(renderer: WebGLRenderer, textures: readonly Texture[], report: StageLoadReport): Promise<void> {
  for (let index = 0; index < textures.length; index++) {
    const texture = textures[index];
    if (texture) renderer.initTexture(texture);
    report.step('upload', index + 1, textures.length);
    await nextFrame();
  }
  report.step('upload', 1, 1);
}

async function compileScene(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, report: StageLoadReport): Promise<void> {
  const meshes: Mesh[] = [];
  scene.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });
  const batches = materialBatches(meshes, (mesh) => materialsOf(mesh).map((material) => material.uuid), COMPILE_LANES);
  const count = batches.length + 1;
  for (let index = 0; index < batches.length; index++) {
    await Promise.all((batches[index] ?? []).map((mesh) => renderer.compileAsync(mesh, camera, scene).catch(() => undefined)));
    report.step('compile', index + 1, count);
  }
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  report.step('compile', count, count);
}

async function loadMascot(scene: Scene, room: Object3D, focus: Vector3, terminal: Terminal | null, report: StageLoadReport): Promise<Performer | null> {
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
    ? { keys: keyTops(keys), lines: terminal.prompts, screen: terminal.place, watchSeconds: responseSeconds(SESSIONS) + 1, idleSeconds: TYPING_IDLE_SECONDS }
    : undefined;
  try {
    const gltf = await new GLTFLoader().loadAsync(MASCOT_MODEL, gltfProgress(report, MASCOT_MODEL_PATH));
    scene.add(gltf.scene);
    const perches = seat ? [seat] : [];
    const mascot = createMascot(gltf.scene, { terrain, start, roamRadius: MASCOT_ROAM, watchSpots, perches, typing, contactShadow: true });
    return mascot ? { mascot, scout: createPerchScout(terrain, start, MASCOT_ROAM, perches) } : null;
  } catch {
    return null;
  }
}

export async function createStage(canvas: HTMLCanvasElement, manifest: SceneManifest, report: StageLoadReport = SILENT_REPORT, shot: Shot | null = null): Promise<Stage> {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.info.autoReset = false;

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
  const camera = new PerspectiveCamera(manifest.camera.verticalFov, 1, NEAR_PLANE, 200);
  camera.position.copy(home);
  camera.lookAt(target);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.45;
  controls.update();
  const homePolar = controls.getPolarAngle();
  const homeAzimuth = controls.getAzimuthalAngle();
  controls.minAzimuthAngle = homeAzimuth - ORBIT_LEFT;
  controls.maxAzimuthAngle = homeAzimuth + ORBIT_RIGHT;
  controls.minPolarAngle = homePolar - ORBIT_POLAR_UP;
  controls.maxPolarAngle = homePolar + ORBIT_POLAR_DOWN;
  controls.enabled = false;
  let entered = false;

  const nightMix: NightMixUniform = { value: 0 };
  const modelId = sceneFileId(manifest.model);
  const [gltf, lightmaps] = await Promise.all([
    blameOn(modelId, new GLTFLoader().loadAsync(assetUrl(manifest, manifest.model), gltfProgress(report, modelId))).then((loaded) => {
      report.fetched(modelId);
      report.processed(modelId);
      return loaded;
    }),
    loadLightmaps(manifest, report),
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
  const github = createGithubScreens(gltf.scene);
  const radio = createRadio();
  const soundClock = performance.now();
  let liveSource: () => Promise<LiveFeed | null> = async () => null;
  const macbook = createMacbook(gltf.scene, {
    camera,
    target,
    radio,
    constrained: lightmapLimit(browserTraits()) !== Number.POSITIVE_INFINITY,
    reducedMotion: shot !== null || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    start: shot?.app,
    stats: sceneStats(gltf.scene, manifest, lightmaps),
    live: () => liveSource(),
  });
  document.addEventListener('visibilitychange', () => radio.suspend(document.hidden));
  const pressed = { x: 0, y: 0, at: 0 };
  const screenRay = new Raycaster();
  canvas.addEventListener('pointerdown', (event) => {
    pressed.x = event.clientX;
    pressed.y = event.clientY;
    pressed.at = performance.now();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!entered || !macbook || Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 5 || performance.now() - pressed.at > 600) return;
    screenRay.setFromCamera(new Vector2((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2), camera);
    const hit = screenRay.intersectObjects(macbook.meshes, false)[0];
    if (hit?.uv) macbook.click(hit.uv.x, hit.uv.y, performance.now());
  });
  if (shot) for (const name of HIDDEN_IN_SHOT) gltf.scene.getObjectByName(name)?.removeFromParent();
  const performer = await loadMascot(scene, gltf.scene, target, terminal, report);
  report.fetched(MASCOT_MODEL_PATH);
  report.processed(MASCOT_MODEL_PATH);
  const mascot = performer?.mascot ?? null;
  const projectors = await createProjectors(
    scene,
    camera,
    canvas,
    (held) => {
      controls.enabled = entered && !held;
    },
    () => entered,
    shot !== null || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  report.fetched(PROJECTOR_MODEL_PATH);
  report.processed(PROJECTOR_MODEL_PATH);
  const heldKeys = new Map<string, number>();
  let pressing: string | null = null;
  let typing = false;
  let mascotAt: [number, number, number] | null = null;
  if (mascot) rig.press(heldKeys);
  const pointer = new Vector2();
  const pointerRay = new Raycaster();
  let pointerMovedAt = -Infinity;
  let pointerSampledAt = -Infinity;
  let attention: Attention = null;
  const client = { x: 0, y: 0 };
  const wallTip = mountWallTip(document.body);
  const wallRay = new Raycaster();
  let wallSampledAt = -Infinity;
  canvas.addEventListener('pointermove', (event) => {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    client.x = event.clientX;
    client.y = event.clientY;
    pointerMovedAt = performance.now();
  });
  canvas.addEventListener('pointerleave', () => {
    pointerMovedAt = -Infinity;
    wallTip.hide();
  });
  function hoverWall(now: number): void {
    if (now - wallSampledAt < POINTER_SAMPLE_MS) return;
    wallSampledAt = now;
    if (now - pointerMovedAt > POINTER_IDLE_MS) return wallTip.hide();
    wallRay.setFromCamera(pointer, camera);
    const cell = github.pick(wallRay);
    if (cell) wallTip.show(cell, client.x, client.y);
    else wallTip.hide();
  }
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

  const viewDirection = home.clone().sub(target).normalize();
  let pixelRatio = shot?.ratio ?? firstPixelRatio(window.devicePixelRatio);
  let framedDistance = homeDistance;
  let distanceFactor = 1;
  function placeCamera(): void {
    camera.position.copy(target).addScaledVector(viewDirection, framedDistance * distanceFactor);
  }
  function resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (width === 0 || height === 0) return;
    const aspect = width / height;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    if (shot) {
      camera.aspect = aspect;
      camera.fov = shot.view.fov;
      camera.position.set(...shot.view.position);
      camera.lookAt(...shot.view.target);
      camera.updateProjectionMatrix();
      return;
    }
    const framing = frameFor(aspect, manifest.camera.verticalFov);
    camera.aspect = aspect;
    camera.fov = framing.verticalFov;
    camera.updateProjectionMatrix();
    framedDistance = homeDistance * framing.distanceFactor;
    controls.minDistance = framedDistance * 0.35;
    controls.maxDistance = framedDistance * 1.25;
    const offset = camera.position.clone().sub(target);
    if (offset.lengthSq() > 0) viewDirection.copy(offset).normalize();
    placeCamera();
  }
  window.addEventListener('resize', resize);
  resize();

  const bakes = [...lightmaps.values()].flatMap((pair) => [pair.day, pair.night]);
  await uploadTextures(renderer, sceneTextures(scene, bakes), report);
  await compileScene(renderer, scene, camera, report);

  let mode: Mode = 'day';
  let progress = 0;
  let last = performance.now();
  let frameSeconds = 1 / 60;
  let frameSink: number[] | null = null;
  let governor: RatioGovernor | null = null;
  let steady: { watch: SteadyWatch; since: number; done: () => void } | null = null;
  let opening: { elapsed: number; done: () => void } | null = null;
  const reading: StageReading = { framesPerSecond: 60, drawCalls: 0, triangles: 0, width: 0, height: 0 };
  function frame(now: number, draw = true): void {
    const elapsed = (now - last) / 1000;
    if (elapsed > 0 && elapsed < 1) frameSeconds += (elapsed - frameSeconds) * FRAME_SMOOTHING;
    frameSink?.push(elapsed * 1000);
    const lowered = governor?.sample(elapsed * 1000);
    if (steady && !opening && steady.watch.sample(elapsed * 1000, now - steady.since)) {
      const finished = steady.done;
      steady = null;
      finished();
    }
    if (lowered) {
      pixelRatio = lowered;
      resize();
    }
    const delta = Math.min(0.1, elapsed);
    last = now;
    progress = stepToward(progress, mode === 'night' ? 1 : 0, delta, TRANSITION_SECONDS);
    const eased = smoothstep(progress);
    nightMix.value = eased;
    background.copy(DAY_BACKGROUND).lerp(NIGHT_BACKGROUND, eased);
    scene.environmentIntensity = DAY_ENVIRONMENT + (NIGHT_ENVIRONMENT - DAY_ENVIRONMENT) * eased;
    rig.update(now / 1000, delta, eased);
    weather?.update(delta, eased, camera);
    projectors?.update(delta, eased);
    github.update(now);
    macbook?.update(now);
    if (entered) hoverWall(now);
    if (mascot) {
      noticePointer(now);
      performer?.scout();
      const show = projectors?.focus();
      const focus: Attention = show ? { kind: 'screen', x: show.x, z: show.z } : attention;
      const pose = mascot.update(delta, eased, focus, rig.keyDepth(pressing));
      pressing = pose.pressing;
      typing = pose.face === 'focus';
      mascotAt = [pose.x, pose.y, pose.z];
      heldKeys.clear();
      if (pressing) heldKeys.set(pressing, 1);
      terminal?.hold(pressing);
      terminal?.update(delta);
    }
    if (turn) {
      turn.elapsed += delta;
      aimCamera(turn.elapsed / TURN_SECONDS);
      if (turn.elapsed >= TURN_SECONDS) stopTurn();
    }
    if (opening) {
      opening.elapsed += delta;
      distanceFactor = openingDistance(opening.elapsed / OPENING_SECONDS);
      placeCamera();
      if (opening.elapsed >= OPENING_SECONDS) settle();
    }
    if (!shot) controls.update();
    if (!draw) return;
    renderer.info.reset();
    projectors?.capture(renderer);
    renderer.render(scene, camera);
    reading.framesPerSecond = 1 / frameSeconds;
    reading.drawCalls = renderer.info.render.calls;
    reading.triangles = renderer.info.render.triangles;
    reading.width = canvas.width;
    reading.height = canvas.height;
  }
  renderer.setAnimationLoop(shot ? null : (now) => frame(now));
  let virtualNow = last;

  async function medianFrameMs(): Promise<number> {
    const sink: number[] = [];
    frameSink = sink;
    while (sink.length < WARMUP_FRAMES) await nextFrame();
    frameSink = null;
    const settled = sink.slice(4).sort((a, b) => a - b);
    return settled[Math.floor(settled.length / 2)] ?? 0;
  }

  for (let round = 1; round <= (shot ? 0 : WARMUP_ROUNDS); round++) {
    const next = nextPixelRatio(pixelRatio, await medianFrameMs());
    report.step('warmup', round, WARMUP_ROUNDS);
    if (next === pixelRatio) break;
    pixelRatio = next;
    resize();
  }
  report.step('warmup', 1, 1);
  if (!shot) governor = createRatioGovernor(pixelRatio);

  let turn: { elapsed: number; azimuth: number; polar: number } | null = null;
  function aimCamera(t: number): void {
    if (!turn) return;
    const radius = camera.position.distanceTo(target);
    const azimuth = turnAngle(turn.azimuth, homeAzimuth + turnAzimuth(camera.aspect), t);
    const polar = turnAngle(turn.polar, homePolar + TURN_POLAR, t);
    camera.position.set(
      target.x + radius * Math.sin(polar) * Math.sin(azimuth),
      target.y + radius * Math.cos(polar),
      target.z + radius * Math.sin(polar) * Math.cos(azimuth),
    );
    camera.lookAt(target);
  }
  function stopTurn(): void {
    turn = null;
    canvas.removeEventListener('pointerdown', stopTurn);
    window.removeEventListener('keydown', stopTurn);
    window.removeEventListener('wheel', stopTurn);
  }
  const skipOpening = () => {
    if (opening) opening.elapsed = OPENING_SECONDS;
  };
  function settle(): void {
    distanceFactor = 1;
    placeCamera();
    entered = true;
    controls.enabled = true;
    canvas.removeEventListener('pointerdown', skipOpening);
    window.removeEventListener('keydown', skipOpening);
    window.removeEventListener('wheel', skipOpening);
    const finished = opening?.done;
    opening = null;
    finished?.();
  }

  return {
    prepareOpening() {
      distanceFactor = OPENING_START;
      placeCamera();
    },
    enter(options = {}) {
      if (options.hold) return Promise.resolve();
      if (!options.animate || distanceFactor === 1) {
        settle();
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        opening = { elapsed: 0, done: resolve };
        canvas.addEventListener('pointerdown', skipOpening);
        window.addEventListener('keydown', skipOpening);
        window.addEventListener('wheel', skipOpening, { passive: true });
      });
    },
    setMode(next, instant = false) {
      mode = next;
      if (instant) progress = next === 'night' ? 1 : 0;
    },
    mode: () => mode,
    reading: () => reading,
    objects: manifest.atlases.reduce((count, atlas) => count + atlas.objects.length, 0),
    lightmaps: manifest.atlases.length * manifest.modes.length,
    showProject: (id) => projectors?.show(id),
    repaintProject: (id) => projectors?.repaint(id),
    focusProjector(animate) {
      if (!entered || turn) return;
      turn = { elapsed: 0, azimuth: controls.getAzimuthalAngle(), polar: controls.getPolarAngle() };
      if (!animate) {
        aimCamera(1);
        stopTurn();
        controls.update();
        return;
      }
      canvas.addEventListener('pointerdown', stopTurn);
      window.addEventListener('keydown', stopTurn);
      window.addEventListener('wheel', stopTurn, { passive: true });
    },
    whenSteady: () =>
      new Promise<void>((resolve) => {
        steady = { watch: createSteadyWatch({ frames: STEADY_FRAMES, maxMs: STEADY_MAX_MS }), since: performance.now(), done: resolve };
      }),
    setLiveSource(load) {
      liveSource = load;
    },
    sound: {
      playing: () => radio.playing,
      toggle: () => radio.toggle((performance.now() - soundClock) / 1000),
      onChange: (listener) => radio.onChange(listener),
    },
    showGithub(summary) {
      const session = gitLogSession(summary.commits, new Date());
      if (session) terminal?.learn(session);
      if (session && shot) terminal?.replay(session);
      return github.show(summary);
    },
    advance(milliseconds, draw = true) {
      virtualNow += milliseconds;
      frame(virtualNow, draw);
      return { typing, pressing, mascot: mascotAt };
    },
    onProjectOpen: (listener) => projectors?.onOpen(listener),
    previewQuality: manifest.preview,
  };
}
