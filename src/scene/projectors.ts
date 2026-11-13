import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import type { Object3D, PerspectiveCamera, Scene } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { PROJECTS } from './projectUi.ts';
import { PANEL_HEIGHT, PANEL_WIDTH, STORIES, drawIdle, drawStory, thumbnailOf } from './showcase.ts';
import type { Story } from './showcase.ts';
import { smoothstep, stepToward } from './transition.ts';

export interface Projectors {
  update(deltaSeconds: number, night: number): void;
  focus(): Vector3 | null;
  show(id: string | null): void;
}

interface Unit {
  root: Object3D;
  story: Story;
  lens: MeshStandardMaterial | null;
  band: MeshStandardMaterial | null;
  beam: Mesh<BufferGeometry, MeshBasicMaterial>;
  panel: Mesh<PlaneGeometry, MeshBasicMaterial>;
  context: CanvasRenderingContext2D | null;
  texture: CanvasTexture;
  thumbnail: HTMLCanvasElement;
  centre: Vector3;
  power: number;
  seconds: number;
  idle: boolean;
}

const MODEL = `${import.meta.env.BASE_URL}library/projector.glb`;
const DESK_TOP = 0.73;
const STANDS: [number, number][] = [[-1.4, 1.1], [-1.2, 1.1], [-1.0, 1.1]];
const LENS = new Vector3(0, 0.056, 0.058);
const PANEL_CENTRES: [number, number, number][] = [[-3.4, 1.85, -0.9], [-2.32, 1.85, -0.9], [-1.24, 1.85, -0.9]];
const PANEL_SPAN = 0.96;
const PANEL_RISE = (PANEL_SPAN * PANEL_HEIGHT) / PANEL_WIDTH;
const WARM_SECONDS = 0.6;
const BEAM_OPACITY = 0.1;
const IDLE_OPACITY = 0.5;
const LENS_GLOW = 3.4;
const NIGHT_BAND = 0.5;
const CLICK_SLOP = 6;
const PANEL_YAW = -0.5;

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

function beamGeometry(apex: Vector3, corners: Vector3[]): BufferGeometry {
  const points = [apex, ...corners];
  const positions = new Float32Array(points.length * 3);
  points.forEach((point, index) => point.toArray(positions, index * 3));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]);
  return geometry;
}

function buildUnit(scene: Scene, model: Object3D, index: number): Unit | null {
  const story = STORIES[index];
  const project = PROJECTS[index];
  const stand = STANDS[index];
  const spot = PANEL_CENTRES[index];
  if (!story || !project || !stand || !spot) return null;
  const root = model.clone(true);
  root.position.set(stand[0], DESK_TOP, stand[1]);
  root.rotation.y = Math.PI;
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
  const canvas = document.createElement('canvas');
  canvas.width = PANEL_WIDTH;
  canvas.height = PANEL_HEIGHT;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const centre = new Vector3(...spot);
  const panel = new Mesh(new PlaneGeometry(PANEL_SPAN, PANEL_RISE), new MeshBasicMaterial({ map: texture, transparent: true, opacity: IDLE_OPACITY, side: DoubleSide, toneMapped: false, depthWrite: false }));
  panel.position.copy(centre);
  panel.rotation.y = PANEL_YAW;
  panel.renderOrder = 2;
  scene.add(panel);
  panel.updateMatrixWorld(true);
  const apex = root.localToWorld(LENS.clone());
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => panel.localToWorld(new Vector3(((x ?? 0) * PANEL_SPAN) / 2, ((y ?? 0) * PANEL_RISE) / 2, 0)));
  const beam = new Mesh(beamGeometry(apex, corners), new MeshBasicMaterial({ color: accent, transparent: true, opacity: 0, blending: AdditiveBlending, side: DoubleSide, depthWrite: false, toneMapped: false }));
  beam.visible = false;
  beam.frustumCulled = false;
  beam.renderOrder = 1;
  scene.add(beam);
  return { root, story, lens, band, beam, panel, context: canvas.getContext('2d'), texture, thumbnail: thumbnailOf(project), centre, power: 0, seconds: 0, idle: false };
}

export async function createProjectors(scene: Scene, camera: PerspectiveCamera, canvas: HTMLCanvasElement): Promise<Projectors | null> {
  let model: Object3D;
  try {
    model = (await new GLTFLoader().loadAsync(MODEL)).scene;
  } catch {
    return null;
  }
  const units = STORIES.map((_, index) => buildUnit(scene, model, index)).filter((unit): unit is Unit => unit !== null);
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const pressed = new Vector2();
  let active = -1;

  function unitAt(event: PointerEvent): number {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
    return units.findIndex((unit) => raycaster.intersectObjects([unit.root, unit.panel], true).length > 0);
  }

  canvas.addEventListener('pointerdown', (event) => pressed.set(event.clientX, event.clientY));
  canvas.addEventListener('pointerup', (event) => {
    if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_SLOP) return;
    const hit = unitAt(event);
    if (hit >= 0) active = active === hit ? -1 : hit;
    else active = -1;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.buttons !== 0) return;
    canvas.style.cursor = unitAt(event) >= 0 ? 'pointer' : '';
  });
  void document.fonts.ready.then(() => {
    for (const unit of units) unit.idle = false;
  });

  return {
    focus: () => units[active]?.centre ?? null,
    show(id) {
      active = units.findIndex((unit) => unit.story.id === id);
    },
    update(deltaSeconds, night) {
      units.forEach((unit, index) => {
        const on = index === active;
        unit.power = stepToward(unit.power, on ? 1 : 0, deltaSeconds, WARM_SECONDS);
        unit.seconds = on ? unit.seconds + deltaSeconds : 0;
        const glow = smoothstep(unit.power);
        if (unit.lens) unit.lens.emissiveIntensity = LENS_GLOW * glow;
        if (unit.band) unit.band.emissiveIntensity = NIGHT_BAND * night + 0.6 * glow;
        unit.beam.visible = glow > 0.001;
        unit.beam.material.opacity = BEAM_OPACITY * glow * (0.85 + 0.15 * Math.sin(unit.seconds * 9));
        unit.panel.material.opacity = IDLE_OPACITY + (1 - IDLE_OPACITY) * glow;
        unit.panel.scale.setScalar(1 + 0.06 * glow);
        if (!unit.context) return;
        if (on) {
          drawStory(unit.context, unit.story, index, unit.seconds, unit.thumbnail);
          unit.texture.needsUpdate = true;
          unit.idle = false;
        } else if (!unit.idle && unit.power === 0) {
          drawIdle(unit.context, unit.story, index);
          unit.texture.needsUpdate = true;
          unit.idle = true;
        }
      });
    },
  };
}
