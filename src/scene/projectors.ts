import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Object3D, PerspectiveCamera, Scene } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { PROJECTS } from './projectUi.ts';
import {
  CHIP_HEIGHT,
  CHIP_ROW,
  FONTS,
  MARGIN,
  PANEL_HEIGHT,
  PANEL_WIDTH,
  REVEAL_SECONDS,
  STORIES,
  TAG_HEIGHT,
  TAG_WIDTH,
  THUMB_HEIGHT,
  THUMB_WIDTH,
  chipWidth,
  drawBack,
  drawBody,
  drawChip,
  drawContent,
  drawGlass,
  drawHalo,
  drawSheen,
  drawTag,
  drawThumbnail,
} from './showcase.ts';
import type { Story } from './showcase.ts';
import { smoothstep, stepToward } from './transition.ts';

export interface Projectors {
  update(deltaSeconds: number, night: number): void;
  focus(): Vector3 | null;
  show(id: string | null): void;
}

type Layer = Mesh<PlaneGeometry, MeshBasicMaterial>;

interface Chip {
  layer: Layer;
  home: Vector3;
  delay: number;
}

interface BeamUniforms {
  [uniform: string]: { value: unknown };
  tint: { value: Color };
  strength: { value: number };
  reach: { value: number };
  clock: { value: number };
}

interface Unit {
  root: Object3D;
  story: Story;
  lens: MeshStandardMaterial | null;
  band: MeshStandardMaterial | null;
  beam: Mesh<BufferGeometry, ShaderMaterial>;
  beamUniforms: BeamUniforms;
  stage: Group;
  shadow: Layer;
  halo: Layer;
  body: Layer;
  glass: Layer;
  content: Layer;
  back: Layer;
  sheen: Layer;
  contentTexture: CanvasTexture;
  contentContext: CanvasRenderingContext2D | null;
  thumbnail: Layer;
  thumbnailHome: Vector3;
  chips: Chip[];
  tag: Layer;
  centre: Vector3;
  apex: Vector3;
  on: boolean;
  power: number;
  seconds: number;
  settled: boolean;
}

const MODEL = `${import.meta.env.BASE_URL}library/projector.glb`;
const DESK_TOP = 0.73;
const STAND_X = -1.28;
const STAND_MIDDLE = 0.82;
const STAND_GAP = 0.3;
const STAND_ROOM = 1.0;
const FACING = -Math.PI / 2;
const PANEL_CENTRE = new Vector3(-2.1, 2.1, 0.82);
const PANEL_YAW = Math.PI / 2;
const PANEL_REACH = 1.8;
const BEAM_REACH = 1.15;
const BEAM_STARTS = 0.1;
const BEAM_SECONDS = 0.55;
const UNFOLD_STARTS = 0.55;
const UNFOLD_SECONDS = 0.6;
const SWEEP_STARTS = 0.95;
const SWEEP_SECONDS = 1.0;
const CONTENT_STARTS = 1.0;
const FLARE = 6;
const FALLBACK_LENS = new Vector3(0, 0.056, 0.058);
const SPAN = 1;
const RISE = (SPAN * PANEL_HEIGHT) / PANEL_WIDTH;
const UNIT = SPAN / PANEL_WIDTH;
const WARM_SECONDS = 0.7;
const STANDBY_GLOW = 0.55;
const LENS_GLOW = 3.6;
const NIGHT_BAND = 0.5;
const CLICK_SLOP = 6;
const BEHIND_FADE = 0.28;
const TAG_SPAN = 0.15;
const TAG_LIFT = 0.19;
const THUMB_SPAN = 0.41;
const DEPTH = { shadow: -0.056, halo: -0.03, body: -0.006, back: -0.012, sheen: 0.006, content: 0.012, chips: 0.045, thumbnail: 0.08 };

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new Vector3(((x ?? 0) * SPAN) / 2, ((y ?? 0) * RISE) / 2, 0));
const corner = new Vector3();

const BEAM_VERTEX = `
attribute float along;
varying float vAlong;
varying vec3 vWorld;
void main() {
  vAlong = along;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const BEAM_FRAGMENT = `
uniform vec3 tint;
uniform float strength;
uniform float reach;
uniform float clock;
varying float vAlong;
varying vec3 vWorld;
float grain(vec3 p) {
  return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
void main() {
  float fall = mix(1.0, 0.16, smoothstep(0.0, 1.0, vAlong));
  float dust = 0.82 + 0.36 * grain(vWorld * 90.0 + vec3(0.0, clock * 6.0, clock * 3.0));
  float lit = 1.0 - smoothstep(reach - 0.12, reach, vAlong);
  float edge = exp(-pow((vAlong - reach) / 0.07, 2.0)) * (1.0 - smoothstep(0.92, 1.05, reach));
  float alpha = strength * (fall * dust * lit + edge * 1.8);
  gl_FragColor = vec4(mix(tint, vec3(1.0), 0.35), alpha);
}`;

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')];
}

function textureOf(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function layerOf(texture: CanvasTexture, width: number, height: number, order: number, additive = false, side: typeof DoubleSide | typeof FrontSide = DoubleSide): Layer {
  const material = new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, side, toneMapped: false, depthWrite: false });
  if (additive) material.blending = AdditiveBlending;
  const layer = new Mesh(new PlaneGeometry(width, height), material);
  layer.renderOrder = order;
  layer.visible = false;
  return layer;
}

function ownMaterial(root: Object3D, name: string): MeshStandardMaterial | null {
  let own: MeshStandardMaterial | null = null;
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial) || node.material.name !== name) return;
    own ??= node.material.clone();
    own.name = name;
    node.material = own;
  });
  return own;
}

function lensOf(root: Object3D): Vector3 {
  const box = new Box3();
  root.traverse((node) => {
    const original: unknown = node.userData.name;
    const name = typeof original === 'string' ? original : node.name;
    if (name.startsWith('projector_lens')) box.expandByObject(node);
  });
  return box.isEmpty() ? root.localToWorld(FALLBACK_LENS.clone()) : box.getCenter(new Vector3());
}

function beamOf(apex: Vector3, corners: Vector3[], uniforms: BeamUniforms): Mesh<BufferGeometry, ShaderMaterial> {
  const points = [apex, ...corners];
  const positions = new Float32Array(points.length * 3);
  points.forEach((point, index) => point.toArray(positions, index * 3));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('along', new BufferAttribute(new Float32Array([0, 1, 1, 1, 1]), 1));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]);
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });
  const beam = new Mesh(geometry, material);
  beam.visible = false;
  beam.frustumCulled = false;
  beam.renderOrder = 1;
  return beam;
}

function standOf(index: number, count: number): [number, number] {
  const gap = Math.min(STAND_GAP, STAND_ROOM / Math.max(1, count - 1));
  return [STAND_X, STAND_MIDDLE + (index - (count - 1) / 2) * gap];
}

function buildUnit(scene: Scene, model: Object3D, index: number): Unit | null {
  const story = STORIES[index];
  const project = PROJECTS[index];
  const stand = standOf(index, STORIES.length);
  if (!story || !project) return null;
  const root = model.clone(true);
  root.position.set(stand[0], DESK_TOP, stand[1]);
  root.rotation.y = FACING;
  scene.add(root);
  root.updateMatrixWorld(true);
  const accent = new Color(story.accent);
  const lens = ownMaterial(root, 'projector_lens');
  const band = ownMaterial(root, 'projector_accent');
  if (lens) lens.emissive.copy(accent);
  if (band) {
    band.color.copy(accent);
    band.emissive.copy(accent);
  }
  const centre = PANEL_CENTRE.clone();
  const stage = new Group();
  stage.position.copy(centre);
  stage.rotation.y = PANEL_YAW;
  stage.scale.setScalar(PANEL_REACH);
  stage.visible = false;
  scene.add(stage);

  const [shadowCanvas, shadowContext] = canvasOf(512, 288);
  if (shadowContext) drawHalo(shadowContext, '#000000', 0.5);
  const shadow = layerOf(textureOf(shadowCanvas), SPAN * 1.5, RISE * 1.5, 2);
  shadow.position.set(0.02, -0.05, DEPTH.shadow);
  const [haloCanvas, haloContext] = canvasOf(512, 288);
  if (haloContext) drawHalo(haloContext, story.accent, 0.9);
  const halo = layerOf(textureOf(haloCanvas), SPAN * 1.7, RISE * 1.7, 3, true);
  halo.position.z = DEPTH.halo;
  const [bodyCanvas, bodyContext] = canvasOf(640, 360);
  if (bodyContext) drawBody(bodyContext, story);
  const body = layerOf(textureOf(bodyCanvas), SPAN, RISE, 3.5);
  body.position.z = DEPTH.body;
  const [glassCanvas, glassContext] = canvasOf(1280, 720);
  if (glassContext) drawGlass(glassContext, story);
  const glass = layerOf(textureOf(glassCanvas), SPAN, RISE, 4);
  const [contentCanvas, contentContext] = canvasOf(PANEL_WIDTH, PANEL_HEIGHT);
  const contentTexture = textureOf(contentCanvas);
  const content = layerOf(contentTexture, SPAN, RISE, 5, false, FrontSide);
  content.position.z = DEPTH.content;
  const [backCanvas, backContext] = canvasOf(PANEL_WIDTH / 2, PANEL_HEIGHT / 2);
  if (backContext) drawBack(backContext, story, index);
  const back = layerOf(textureOf(backCanvas), SPAN, RISE, 5, false, FrontSide);
  back.position.z = DEPTH.back;
  back.rotation.y = Math.PI;
  const [sheenCanvas, sheenContext] = canvasOf(512, 288);
  if (sheenContext) drawSheen(sheenContext);
  const sheen = layerOf(textureOf(sheenCanvas), SPAN * 0.97, RISE * 0.95, 5, true, FrontSide);
  sheen.position.z = DEPTH.sheen;
  const [thumbCanvas, thumbContext] = canvasOf(THUMB_WIDTH, THUMB_HEIGHT);
  if (thumbContext) drawThumbnail(thumbContext, project);
  const thumbnail = layerOf(textureOf(thumbCanvas), THUMB_SPAN, (THUMB_SPAN * THUMB_HEIGHT) / THUMB_WIDTH, 7, false, FrontSide);
  const thumbnailHome = new Vector3(SPAN / 2 - THUMB_SPAN / 2 - 0.056, 0.02, DEPTH.thumbnail);
  thumbnail.position.copy(thumbnailHome);
  thumbnail.rotation.y = -0.1;
  const chips: Chip[] = [];
  const [, measure] = canvasOf(8, 8);
  let cursor = MARGIN;
  story.stack.forEach((tool, order) => {
    const width = measure ? chipWidth(measure, tool) : 160;
    const [chipCanvas, chipContext] = canvasOf(width, CHIP_HEIGHT);
    if (chipContext) drawChip(chipContext, tool, story.accent);
    const layer = layerOf(textureOf(chipCanvas), width * UNIT, CHIP_HEIGHT * UNIT, 6, false, FrontSide);
    const home = new Vector3(-SPAN / 2 + (cursor + width / 2) * UNIT, RISE / 2 - (CHIP_ROW + CHIP_HEIGHT / 2) * UNIT, DEPTH.chips);
    layer.position.copy(home);
    chips.push({ layer, home, delay: CONTENT_STARTS + 1.9 + order * 0.09 });
    cursor += width + 14;
  });
  stage.add(shadow, halo, body, glass, sheen, content, back, thumbnail, ...chips.map((chip) => chip.layer));
  stage.updateMatrixWorld(true);

  const [tagCanvas, tagContext] = canvasOf(TAG_WIDTH, TAG_HEIGHT);
  if (tagContext) drawTag(tagContext, story, index);
  const tag = layerOf(textureOf(tagCanvas), TAG_SPAN, (TAG_SPAN * TAG_HEIGHT) / TAG_WIDTH, 8);
  tag.position.set(stand[0], DESK_TOP + TAG_LIFT, stand[1]);
  tag.rotation.order = 'YXZ';
  tag.visible = true;
  scene.add(tag);

  const apex = lensOf(root);
  const corners = CORNERS.map((corner) => stage.localToWorld(corner.clone()));
  const beamUniforms: BeamUniforms = { tint: { value: accent }, strength: { value: 0 }, reach: { value: 0 }, clock: { value: 0 } };
  const beam = beamOf(apex, corners, beamUniforms);
  scene.add(beam);
  return { root, story, lens, band, beam, beamUniforms, stage, shadow, halo, body, glass, content, back, sheen, contentTexture, contentContext, thumbnail, thumbnailHome, chips, tag, centre, apex, on: false, power: 0, seconds: 0, settled: false };
}

async function fontsReady(): Promise<void> {
  const loading = Promise.all(FONTS.map((font) => document.fonts.load(font))).catch(() => []);
  await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, 4000))]);
}

export async function createProjectors(scene: Scene, camera: PerspectiveCamera, canvas: HTMLCanvasElement): Promise<Projectors | null> {
  let model: Object3D;
  try {
    model = (await new GLTFLoader().loadAsync(MODEL)).scene;
  } catch {
    return null;
  }
  await fontsReady();
  const units = STORIES.map((_, index) => buildUnit(scene, model, index)).filter((unit): unit is Unit => unit !== null);
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const pressed = new Vector2();
  let clock = 0;

  function light(index: number): void {
    units.forEach((unit, order) => {
      unit.on = order === index;
    });
  }

  function unitAt(event: PointerEvent): number {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
    return units.findIndex((unit) => raycaster.intersectObjects(unit.on ? [unit.root, unit.glass] : [unit.root, unit.tag], true).length > 0);
  }

  canvas.addEventListener('pointerdown', (event) => pressed.set(event.clientX, event.clientY));
  canvas.addEventListener('pointerup', (event) => {
    if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_SLOP) return;
    const hit = unitAt(event);
    light(hit >= 0 && !units[hit]?.on ? hit : -1);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.buttons !== 0) return;
    canvas.style.cursor = unitAt(event) >= 0 ? 'pointer' : '';
  });

  return {
    focus: () => units.find((unit) => unit.on)?.centre ?? null,
    show(id) {
      light(units.findIndex((unit) => unit.story.id === id));
    },
    update(deltaSeconds, night) {
      clock += deltaSeconds;
      units.forEach((unit, index) => {
        const on = unit.on;
        unit.power = stepToward(unit.power, on ? 1 : 0, deltaSeconds, WARM_SECONDS);
        if (on) unit.seconds += deltaSeconds;
        else if (unit.power === 0) unit.seconds = 0;
        const glow = smoothstep(unit.power);
        const standby = STANDBY_GLOW * (0.7 + 0.3 * Math.sin(clock * 1.6 + index * 2.1));
        const flare = on ? FLARE * Math.exp(-unit.seconds * 5) : 0;
        if (unit.lens) unit.lens.emissiveIntensity = standby + (LENS_GLOW + flare - standby) * glow;
        if (unit.band) unit.band.emissiveIntensity = NIGHT_BAND * night + 0.6 * glow;
        unit.tag.material.opacity = 0.92 - 0.3 * glow;
        unit.tag.visible = !on;
        unit.tag.position.y = DESK_TOP + TAG_LIFT + 0.004 * Math.sin(clock * 1.3 + index * 1.7);
        unit.tag.rotation.set(-0.25, Math.atan2(camera.position.x - unit.tag.position.x, camera.position.z - unit.tag.position.z), 0);
        const visible = glow > 0.001;
        unit.stage.visible = visible;
        unit.beam.visible = visible;
        if (!visible) {
          unit.settled = false;
          return;
        }
        unit.beamUniforms.strength.value = (0.3 - 0.08 * night) * glow;
        unit.beamUniforms.clock.value = clock;
        unit.beamUniforms.reach.value = on ? BEAM_REACH * smoothstep(Math.min(1, Math.max(0, (unit.seconds - BEAM_STARTS) / BEAM_SECONDS))) : BEAM_REACH;
        const unfold = on ? smoothstep(Math.min(1, Math.max(0, (unit.seconds - UNFOLD_STARTS) / UNFOLD_SECONDS))) : 1;
        const lit = glow * unfold;
        unit.stage.scale.set(PANEL_REACH * (0.5 + 0.5 * unfold), PANEL_REACH * (0.015 + 0.985 * unfold), PANEL_REACH);
        unit.stage.position.y = unit.centre.y + 0.006 * Math.sin(clock * 1.1 + index);
        unit.stage.updateMatrixWorld(true);
        const positions = unit.beam.geometry.getAttribute('position');
        CORNERS.forEach((local, order) => {
          unit.stage.localToWorld(corner.copy(local));
          positions.setXYZ(order + 1, corner.x, corner.y, corner.z);
        });
        positions.needsUpdate = true;
        for (const layer of [unit.shadow, unit.halo, unit.body, unit.glass, unit.content, unit.back]) layer.visible = true;
        const facing = (Math.sin(PANEL_YAW) * (camera.position.x - unit.centre.x) + Math.cos(PANEL_YAW) * (camera.position.z - unit.centre.z)) / camera.position.distanceTo(unit.centre);
        const front = smoothstep(Math.min(1, Math.max(0, (facing + 0.15) / 0.4)));
        unit.shadow.material.opacity = (0.5 - 0.3 * night) * lit * front;
        unit.halo.material.opacity = (0.1 + 0.2 * night) * glow * (BEHIND_FADE + (1 - BEHIND_FADE) * front);
        unit.glass.material.opacity = (0.35 + 0.65 * unfold) * glow * (BEHIND_FADE + (1 - BEHIND_FADE) * front);
        unit.body.material.opacity = (0.3 + 0.55 * (1 - night)) * lit * (BEHIND_FADE + (1 - BEHIND_FADE) * front);
        unit.content.material.opacity = lit;
        unit.back.material.opacity = lit * (1 - front);
        const sweep = on ? (unit.seconds - SWEEP_STARTS) / SWEEP_SECONDS : 2;
        unit.sheen.visible = sweep > 0 && sweep < 1;
        unit.sheen.material.opacity = 0.55 * glow * Math.sin(Math.PI * Math.min(1, Math.max(0, sweep)));
        unit.sheen.material.map?.offset.set(1.1 - 2.2 * sweep, 0);
        const float = Math.sin(clock * 0.9 + index);
        const opened = smoothstep(Math.min(1, Math.max(0, (unit.seconds - CONTENT_STARTS - 0.5) / 1.1))) * glow;
        unit.thumbnail.visible = opened > 0.001;
        unit.thumbnail.material.opacity = opened;
        unit.thumbnail.position.set(unit.thumbnailHome.x + 0.05 * (1 - opened), unit.thumbnailHome.y + 0.006 * float, unit.thumbnailHome.z * (0.3 + 0.7 * opened));
        for (const chip of unit.chips) {
          const popped = smoothstep(Math.min(1, Math.max(0, (unit.seconds - chip.delay) / 0.6))) * glow;
          chip.layer.visible = popped > 0.001;
          chip.layer.material.opacity = popped;
          chip.layer.position.set(chip.home.x, chip.home.y - 0.02 * (1 - popped), chip.home.z * popped);
        }
        if (unit.contentContext && !unit.settled) {
          drawContent(unit.contentContext, unit.story, index, unit.seconds - CONTENT_STARTS);
          unit.contentTexture.needsUpdate = true;
          unit.settled = unit.seconds > REVEAL_SECONDS + CONTENT_STARTS;
        }
      });
    },
  };
}
