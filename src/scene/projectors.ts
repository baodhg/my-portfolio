import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  Group,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { PROJECTS } from './projectUi.ts';
import {
  CHIP_HEIGHT,
  CHIP_ROW,
  FONTS,
  HEADER_HEIGHT,
  HEADER_WIDTH,
  ICE,
  MARGIN,
  PANEL_HEIGHT,
  PANEL_WIDTH,
  STORIES,
  TAG_HEIGHT,
  TAG_WIDTH,
  THUMB_HEIGHT,
  THUMB_WIDTH,
  chipWidth,
  drawChip,
  drawContent,
  drawHeader,
  drawTag,
  drawThumbnail,
} from './showcase.ts';
import { smoothstep, stepToward } from './transition.ts';

export interface Projectors {
  update(deltaSeconds: number, night: number): void;
  capture(renderer: WebGLRenderer): void;
  focus(): Vector3 | null;
  show(id: string | null): void;
}

type Plate = Mesh<PlaneGeometry, MeshBasicMaterial>;

interface Shared {
  [uniform: string]: { value: unknown };
  backdrop: { value: unknown };
  screen: { value: Vector2 };
  night: { value: number };
}

interface CardUniforms {
  [uniform: string]: { value: unknown };
  opacity: { value: number };
  shown: { value: number };
  shell: { value: number };
}

interface Card {
  pivot: Group;
  face: Mesh<PlaneGeometry, ShaderMaterial>;
  faceUniforms: CardUniforms;
  shell: Mesh<PlaneGeometry, ShaderMaterial>;
  shellUniforms: CardUniforms;
  thumbnail: Plate;
}

interface BeamUniforms {
  [uniform: string]: { value: unknown };
  tint: { value: Color };
  strength: { value: number };
  reach: { value: number };
  clock: { value: number };
}

const MODEL = `${import.meta.env.BASE_URL}library/projector.glb`;
const DESK_TOP = 0.73;
const STAND = new Vector3(-1.28, DESK_TOP, 0.82);
const FACING = -Math.PI / 2;
const PROJECTOR_SCALE = 1.5;
const FALLBACK_LENS = new Vector3(0, 0.1, 0.03);
const DECK_CENTRE = new Vector3(-2.1, 1.78, 0.82);
const DECK_YAW = Math.PI / 2;
const DECK_REACH = 1.45;
const SPAN = 1;
const RISE = (SPAN * PANEL_HEIGHT) / PANEL_WIDTH;
const UNIT = SPAN / PANEL_WIDTH;
const RADIUS = 0.06;
const ORBIT_RADIUS = 0.92;
const ORBIT_STEP = 1.05;
const ORBIT_TURN = 0.78;
const ORBIT_SHRINK = 0.16;
const ORBIT_LIFT = 0.07;
const SHELL_DEPTH = 0.035;
const THUMB_SPAN = 0.41;
const THUMB_LIFT = 0.05;
const HEADER_SPAN = 0.86;
const HEADER_LIFT = 0.17;
const WARM_SECONDS = 0.7;
const BEAM_REACH = 1.15;
const BEAM_STARTS = 0.1;
const BEAM_SECONDS = 0.55;
const UNFOLD_STARTS = 0.55;
const UNFOLD_SECONDS = 0.6;
const SPREAD_STARTS = 1.25;
const SPREAD_SECONDS = 0.9;
const CONTENT_STARTS = 1.5;
const CONTENT_SECONDS = 0.8;
const STANDBY_GLOW = 0.55;
const LENS_GLOW = 3.6;
const FLARE = 6;
const NIGHT_BAND = 0.5;
const CLICK_SLOP = 6;
const DRAG_PIXELS = 260;
const SLIDE_RATE = 9;
const BEHIND_FADE = 0.3;
const TAG_SPAN = 0.17;
const TAG_LIFT = 0.25;
const LIGHT = new Color('#fffdf8');
const INK = new Color('#1c2233');

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new Vector3(((x ?? 0) * SPAN) / 2, ((y ?? 0) * RISE) / 2, 0));
const corner = new Vector3();
const size = new Vector2();

const CARD_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const CARD_FRAGMENT = `
uniform sampler2D backdrop;
uniform sampler2D content;
uniform vec2 screen;
uniform vec2 extent;
uniform float radius;
uniform float opacity;
uniform float shown;
uniform float shell;
uniform float night;
varying vec2 vUv;

float slab(vec2 point) {
  vec2 q = abs(point) - extent * 0.5 + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

vec3 behind(vec2 at, float blur) {
  return textureLod(backdrop, clamp(at, 0.002, 0.998), blur).rgb;
}

vec3 frosted(vec2 at, float blur) {
  vec2 reach = 5.0 / screen;
  return behind(at, blur) * 0.36 + 0.16 * (behind(at + reach, blur) + behind(at - reach, blur) + behind(at + vec2(reach.x, -reach.y), blur) + behind(at + vec2(-reach.x, reach.y), blur));
}

void main() {
  vec2 point = (vUv - 0.5) * extent;
  float away = slab(point);
  float soft = fwidth(away);
  float inside = 1.0 - smoothstep(-soft, soft, away);
  if (inside <= 0.0) discard;
  float bevel = smoothstep(-0.085, 0.0, away);
  vec2 probe = vec2(0.003, 0.0);
  vec2 slope = vec2(slab(point + probe.xy) - slab(point - probe.xy), slab(point + probe.yx) - slab(point - probe.yx));
  vec2 normal = slope / max(length(slope), 0.0001);
  vec2 at = gl_FragCoord.xy / screen;
  vec2 bend = -normal * bevel * bevel * 0.06;
  float blur = mix(3.4, 1.6, bevel);
  vec3 glass = vec3(frosted(at + bend * 0.78, blur).r, frosted(at + bend, blur).g, frosted(at + bend * 1.22, blur).b);
  float luma = dot(glass, vec3(0.2126, 0.7152, 0.0722));
  glass = mix(vec3(luma), glass, 1.4);
  glass = mix(glass, mix(vec3(1.0), vec3(0.46, 0.64, 1.0), night), mix(0.1, 0.085, night) * mix(0.55, 1.35, vUv.y));
  float face = 1.0 - shell;
  float ink = mix(0.68, 0.26, night) * mix(0.55, 1.0, smoothstep(0.0, 0.62, 1.0 - vUv.y));
  glass = mix(glass, vec3(0.004, 0.006, 0.014), ink * face);
  glass += vec3(1.0) * mix(0.04, 0.012, night) * smoothstep(0.4, 1.0, vUv.y) * face;
  glass += vec3(0.78, 0.87, 1.0) * mix(0.2, 0.12, night) * bevel * bevel;
  vec4 ui = texture2D(content, vUv);
  float facing = gl_FrontFacing ? 1.0 : 0.0;
  glass = mix(glass, ui.rgb * 2.0, ui.a * shown * face * facing);
  float across = (vUv.x + 1.0 - vUv.y) * 0.5;
  float lobe = across < 0.5 ? 1.0 - smoothstep(0.0, 0.5, across) : 0.45 * smoothstep(0.5, 1.0, across);
  float rim = 1.0 - smoothstep(0.0, 0.009, -away);
  float light = mix(1.8, 3.2, night);
  glass = mix(glass, vec3(light), rim * max(lobe, 0.22));
  gl_FragColor = vec4(glass, inside * opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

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
  gl_FragColor = vec4(tint, alpha);
}`;

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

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

function plateOf(texture: CanvasTexture, width: number, height: number, side: typeof DoubleSide | typeof FrontSide): Plate {
  const material = new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, side, toneMapped: false, depthWrite: false });
  return new Mesh(new PlaneGeometry(width, height), material);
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
  const centre = new Vector3();
  let found = false;
  root.traverse((node) => {
    const original: unknown = node.userData.name;
    const name = typeof original === 'string' ? original : node.name;
    if (found || !(node instanceof Mesh) || !name.startsWith('projector_lens')) return;
    node.geometry.computeBoundingBox();
    node.geometry.boundingBox?.getCenter(centre);
    node.localToWorld(centre);
    found = true;
  });
  return found ? centre : root.localToWorld(FALLBACK_LENS.clone());
}

function beamOf(apex: Vector3, uniforms: BeamUniforms): Mesh<BufferGeometry, ShaderMaterial> {
  const positions = new Float32Array(15);
  apex.toArray(positions, 0);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('along', new BufferAttribute(new Float32Array([0, 1, 1, 1, 1]), 1));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]);
  const material = new ShaderMaterial({ uniforms, vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false });
  const beam = new Mesh(geometry, material);
  beam.visible = false;
  beam.frustumCulled = false;
  beam.renderOrder = 1;
  return beam;
}

function glassOf(shared: Shared, content: CanvasTexture, shell: number): [Mesh<PlaneGeometry, ShaderMaterial>, CardUniforms] {
  const uniforms: CardUniforms = {
    backdrop: shared.backdrop,
    screen: shared.screen,
    night: shared.night,
    content: { value: content },
    extent: { value: new Vector2(SPAN, RISE) },
    radius: { value: RADIUS },
    opacity: { value: 0 },
    shown: { value: 0 },
    shell: { value: shell },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader: CARD_VERTEX, fragmentShader: CARD_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide });
  return [new Mesh(new PlaneGeometry(SPAN, RISE), material), uniforms];
}

function buildCard(deck: Group, shared: Shared, index: number): Card | null {
  const story = STORIES[index];
  const project = PROJECTS[index];
  if (!story || !project) return null;
  const [canvas, context] = canvasOf(PANEL_WIDTH, PANEL_HEIGHT);
  if (context) {
    drawContent(context, story, index, 99);
    let cursor = MARGIN;
    for (const tool of story.stack) {
      const [chip, paint] = canvasOf(chipWidth(context, tool), CHIP_HEIGHT);
      if (paint) drawChip(paint, tool, ICE);
      context.drawImage(chip, cursor, CHIP_ROW);
      cursor += chip.width + 14;
    }
  }
  const content = textureOf(canvas);
  const pivot = new Group();
  const [face, faceUniforms] = glassOf(shared, content, 0);
  const [shell, shellUniforms] = glassOf(shared, content, 1);
  shell.position.z = -SHELL_DEPTH;
  const [thumbCanvas, thumbContext] = canvasOf(THUMB_WIDTH, THUMB_HEIGHT);
  if (thumbContext) drawThumbnail(thumbContext, project);
  const thumbnail = plateOf(textureOf(thumbCanvas), THUMB_SPAN, (THUMB_SPAN * THUMB_HEIGHT) / THUMB_WIDTH, FrontSide);
  thumbnail.position.set(SPAN / 2 - THUMB_SPAN / 2 - MARGIN * UNIT * 0.86, 0.03, THUMB_LIFT);
  pivot.add(shell, face, thumbnail);
  deck.add(pivot);
  return { pivot, face, faceUniforms, shell, shellUniforms, thumbnail };
}

async function fontsReady(): Promise<void> {
  const loading = Promise.all(FONTS.map((font) => document.fonts.load(font))).catch(() => []);
  await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, 4000))]);
}

export async function createProjectors(scene: Scene, camera: PerspectiveCamera, canvas: HTMLCanvasElement, hold: (held: boolean) => void): Promise<Projectors | null> {
  let model: Object3D;
  try {
    model = (await new GLTFLoader().loadAsync(MODEL)).scene;
  } catch {
    return null;
  }
  await fontsReady();
  const root = model.clone(true);
  root.position.copy(STAND);
  root.rotation.y = FACING;
  root.scale.setScalar(PROJECTOR_SCALE);
  scene.add(root);
  root.updateMatrixWorld(true);
  const lens = ownMaterial(root, 'projector_lens');
  const band = ownMaterial(root, 'projector_accent');
  if (lens) lens.emissive.copy(LIGHT);
  if (band) {
    band.color.copy(LIGHT);
    band.emissive.copy(LIGHT);
  }
  const apex = lensOf(root);

  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: true });
  target.texture.generateMipmaps = true;
  target.texture.minFilter = LinearMipmapLinearFilter;
  target.texture.magFilter = LinearFilter;
  const shared: Shared = { backdrop: { value: target.texture }, screen: { value: new Vector2(1, 1) }, night: { value: 0 } };

  const deck = new Group();
  deck.position.copy(DECK_CENTRE);
  deck.rotation.y = DECK_YAW;
  deck.visible = false;
  scene.add(deck);
  const cards = STORIES.map((_, index) => buildCard(deck, shared, index)).filter((card): card is Card => card !== null);
  const [headerCanvas, headerContext] = canvasOf(HEADER_WIDTH, HEADER_HEIGHT);
  const headerTexture = textureOf(headerCanvas);
  const header = plateOf(headerTexture, HEADER_SPAN, (HEADER_SPAN * HEADER_HEIGHT) / HEADER_WIDTH, FrontSide);
  header.position.set(0, RISE / 2 + HEADER_LIFT, 0);
  header.renderOrder = 30;
  deck.add(header);
  let stamp = '';

  const [tagCanvas, tagContext] = canvasOf(TAG_WIDTH, TAG_HEIGHT);
  const first = STORIES[0];
  if (tagContext && first) drawTag(tagContext, { ...first, title: 'Projects', accent: ICE }, STORIES.length - 1);
  const tag = plateOf(textureOf(tagCanvas), TAG_SPAN, (TAG_SPAN * TAG_HEIGHT) / TAG_WIDTH, DoubleSide);
  tag.position.set(STAND.x, DESK_TOP + TAG_LIFT, STAND.z);
  tag.rotation.order = 'YXZ';
  tag.renderOrder = 8;
  scene.add(tag);

  const beamUniforms: BeamUniforms = { tint: { value: LIGHT }, strength: { value: 0 }, reach: { value: 0 }, clock: { value: 0 } };
  const beam = beamOf(apex, beamUniforms);
  scene.add(beam);

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const pressed = new Vector2();
  let on = false;
  let power = 0;
  let seconds = 0;
  let clock = 0;
  let position = 0;
  let goal = 0;
  let drag: { from: number; start: number } | null = null;

  function aim(event: PointerEvent): void {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
  }

  function cardAt(event: PointerEvent): number {
    if (!on) return -1;
    aim(event);
    let nearest = -1;
    let reach = Infinity;
    cards.forEach((card, index) => {
      const hit = raycaster.intersectObject(card.face, false)[0];
      if (hit && hit.distance < reach && card.faceUniforms.opacity.value > 0.2) {
        reach = hit.distance;
        nearest = index;
      }
    });
    return nearest;
  }

  function onDevice(event: PointerEvent): boolean {
    aim(event);
    return raycaster.intersectObjects(on ? [root] : [root, tag], true).length > 0;
  }

  function slide(to: number): void {
    goal = Math.min(cards.length - 1, Math.max(0, to));
  }

  canvas.addEventListener('pointerdown', (event) => {
    pressed.set(event.clientX, event.clientY);
    if (cardAt(event) < 0) return;
    drag = { from: event.clientX, start: position };
    hold(true);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag) {
      position = Math.min(cards.length - 0.6, Math.max(-0.4, drag.start - (event.clientX - drag.from) / DRAG_PIXELS));
      slide(Math.round(position));
      return;
    }
    if (event.buttons !== 0) return;
    canvas.style.cursor = onDevice(event) ? 'pointer' : cardAt(event) >= 0 ? 'grab' : '';
  });
  window.addEventListener('pointerup', (event) => {
    const moved = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_SLOP;
    if (drag) {
      drag = null;
      setTimeout(() => hold(false), 0);
      const picked = cardAt(event);
      if (!moved && picked >= 0) slide(picked);
      return;
    }
    if (moved || event.target !== canvas) return;
    on = onDevice(event) ? !on : false;
  });
  window.addEventListener('keydown', (event) => {
    if (!on) return;
    if (event.key === 'ArrowRight') slide(goal + 1);
    if (event.key === 'ArrowLeft') slide(goal - 1);
  });

  return {
    focus: () => (on ? DECK_CENTRE : null),
    show(id) {
      const index = STORIES.findIndex((story) => story.id === id);
      if (index >= 0 && !on) position = index;
      if (index >= 0) slide(index);
      on = index >= 0;
    },
    capture(renderer) {
      if (!deck.visible) return;
      renderer.getDrawingBufferSize(size);
      shared.screen.value.copy(size);
      const width = Math.max(2, Math.floor(size.x / 2));
      const height = Math.max(2, Math.floor(size.y / 2));
      if (target.width !== width || target.height !== height) target.setSize(width, height);
      deck.visible = false;
      beam.visible = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      deck.visible = true;
      beam.visible = true;
    },
    update(deltaSeconds, night) {
      clock += deltaSeconds;
      power = stepToward(power, on ? 1 : 0, deltaSeconds, WARM_SECONDS);
      if (on) seconds += deltaSeconds;
      else if (power === 0) seconds = 0;
      const glow = smoothstep(power);
      const standby = STANDBY_GLOW * (0.7 + 0.3 * Math.sin(clock * 1.6));
      const flare = on ? FLARE * Math.exp(-seconds * 5) : 0;
      if (lens) lens.emissiveIntensity = standby + (LENS_GLOW + flare - standby) * glow;
      if (band) band.emissiveIntensity = NIGHT_BAND * night + 0.8 * glow;
      tag.visible = glow < 0.99;
      tag.material.opacity = 0.92 * (1 - glow);
      tag.position.y = DESK_TOP + TAG_LIFT + 0.004 * Math.sin(clock * 1.3);
      tag.rotation.set(-0.25, Math.atan2(camera.position.x - tag.position.x, camera.position.z - tag.position.z), 0);
      const visible = glow > 0.001;
      deck.visible = visible;
      beam.visible = visible;
      if (!visible) return;
      if (!drag) position += (goal - position) * (1 - Math.exp(-deltaSeconds * SLIDE_RATE));
      shared.night.value = night;
      const unfold = on ? smoothstep(clamp((seconds - UNFOLD_STARTS) / UNFOLD_SECONDS)) : 1;
      const spread = on ? smoothstep(clamp((seconds - SPREAD_STARTS) / SPREAD_SECONDS)) : 1;
      const reveal = on ? smoothstep(clamp((seconds - CONTENT_STARTS) / CONTENT_SECONDS)) : 1;
      const lit = glow * unfold;
      beamUniforms.strength.value = (0.3 - 0.08 * night) * glow;
      beamUniforms.clock.value = clock;
      beamUniforms.reach.value = on ? BEAM_REACH * smoothstep(clamp((seconds - BEAM_STARTS) / BEAM_SECONDS)) : BEAM_REACH;
      deck.position.y = DECK_CENTRE.y + 0.006 * Math.sin(clock * 1.1);
      deck.scale.set(DECK_REACH * (0.5 + 0.5 * unfold), DECK_REACH * (0.015 + 0.985 * unfold), DECK_REACH);
      deck.updateMatrixWorld(true);
      const positions = beam.geometry.getAttribute('position');
      CORNERS.forEach((local, order) => {
        deck.localToWorld(corner.copy(local));
        positions.setXYZ(order + 1, corner.x, corner.y, corner.z);
      });
      positions.needsUpdate = true;
      const facing = (Math.sin(DECK_YAW) * (camera.position.x - DECK_CENTRE.x) + Math.cos(DECK_YAW) * (camera.position.z - DECK_CENTRE.z)) / camera.position.distanceTo(DECK_CENTRE);
      const front = BEHIND_FADE + (1 - BEHIND_FADE) * smoothstep(clamp((facing + 0.15) / 0.4));
      cards.forEach((card, index) => {
        const rest = Math.max(-Math.PI, Math.min(Math.PI, (index - position) * Math.min(ORBIT_STEP, (2 * Math.PI) / cards.length)));
        const angle = rest + Math.sign(rest) * (1 - spread) * (Math.PI - Math.abs(rest));
        const depth = 1 - Math.cos(angle);
        card.pivot.position.set(ORBIT_RADIUS * Math.sin(angle), ORBIT_LIFT * depth, -ORBIT_RADIUS * depth - index * 0.0004);
        card.pivot.rotation.y = angle * ORBIT_TURN;
        card.pivot.scale.setScalar(1 - ORBIT_SHRINK * depth);
        const round = Math.abs(angle);
        const seen = lit * front * (1 - smoothstep(clamp((round - 2.2) / 0.9))) * (1 - 0.5 * smoothstep(clamp((round - 1.3) / 1.1)));
        const order = 20 - depth * 6;
        card.face.renderOrder = order;
        card.shell.renderOrder = order - 0.5;
        card.thumbnail.renderOrder = order + 0.3;
        card.pivot.visible = seen > 0.002;
        card.faceUniforms.opacity.value = seen;
        card.shellUniforms.opacity.value = seen * 0.55;
        card.faceUniforms.shown.value = reveal;
        card.thumbnail.material.opacity = seen * reveal;
        card.thumbnail.position.z = THUMB_LIFT * (0.3 + 0.7 * reveal);
      });
      const now = new Date();
      const current = `${now.getHours()}:${now.getMinutes()}:${Math.round(position)}`;
      if (headerContext && current !== stamp) {
        stamp = current;
        drawHeader(headerContext, now, Math.round(position), cards.length);
        headerTexture.needsUpdate = true;
      }
      header.material.color.setScalar(1).lerp(INK, 1 - night);
      header.material.opacity = lit * front * reveal;
    },
  };
}
