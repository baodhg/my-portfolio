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

import type { Place } from '../library/mascot.ts';
import { PROJECTS, UI_HEIGHT, UI_WIDTH } from './projectUi.ts';
import type { Project } from './projectUi.ts';
import { stepToward, smoothstep } from './transition.ts';

export interface Projectors {
  update(deltaSeconds: number, night: number): void;
  watching(): Place | null;
}

interface Unit {
  root: Object3D;
  lens: MeshStandardMaterial | null;
  band: MeshStandardMaterial | null;
  beam: Mesh<BufferGeometry, MeshBasicMaterial>;
  screen: Mesh<PlaneGeometry, MeshBasicMaterial>;
  centre: Vector3;
  power: number;
}

const MODEL = `${import.meta.env.BASE_URL}library/projector.glb`;
const SCALE = 2.2;
const LENS = new Vector3(0, 0.056, 0.058);
const THROW = 1.25;
const RAISE = 0.62;
const SCREEN_WIDTH = 1.25;
const SCREEN_HEIGHT = (SCREEN_WIDTH * UI_HEIGHT) / UI_WIDTH;
const FORWARD = new Vector2(0.5, -0.86).normalize();
const STANDS: [number, number][] = [[1.5, 1.55], [1.72, 0.85], [1.94, 0.15]];
const WARM_SECONDS = 0.7;
const BEAM_OPACITY = 0.13;
const LENS_GLOW = 3.2;
const NIGHT_BAND = 0.5;
const CLICK_SLOP = 6;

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

function uiTexture(project: Project): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = UI_WIDTH;
  canvas.height = UI_HEIGHT;
  const context = canvas.getContext('2d');
  if (context) project.draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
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

function buildUnit(scene: Scene, model: Object3D, project: Project, stand: [number, number]): Unit {
  const root = model.clone(true);
  const yaw = Math.atan2(FORWARD.x, FORWARD.y);
  root.position.set(stand[0], 0, stand[1]);
  root.rotation.y = yaw;
  root.scale.setScalar(SCALE);
  scene.add(root);
  root.updateMatrixWorld(true);
  const accent = new Color(project.accent);
  const lens = ownMaterial(root, 'projector_lens');
  const band = ownMaterial(root, 'projector_accent');
  if (lens) lens.emissive.copy(accent);
  if (band) {
    band.color.copy(accent);
    band.emissive.copy(accent);
  }
  const apex = root.localToWorld(LENS.clone());
  const ahead = new Vector3(FORWARD.x, 0, FORWARD.y);
  const centre = apex.clone().addScaledVector(ahead, THROW);
  centre.y += RAISE;
  const screen = new Mesh(
    new PlaneGeometry(SCREEN_WIDTH, SCREEN_HEIGHT),
    new MeshBasicMaterial({ map: uiTexture(project), transparent: true, opacity: 0, side: DoubleSide, toneMapped: false, depthWrite: false }),
  );
  screen.position.copy(centre);
  screen.rotation.y = yaw + Math.PI;
  screen.visible = false;
  scene.add(screen);
  screen.updateMatrixWorld(true);
  const half = new Vector2(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2);
  const corners = [new Vector3(-half.x, -half.y, 0), new Vector3(half.x, -half.y, 0), new Vector3(half.x, half.y, 0), new Vector3(-half.x, half.y, 0)].map((corner) => screen.localToWorld(corner));
  const beam = new Mesh(
    beamGeometry(apex, corners),
    new MeshBasicMaterial({ color: accent, transparent: true, opacity: 0, blending: AdditiveBlending, side: DoubleSide, depthWrite: false, toneMapped: false }),
  );
  beam.visible = false;
  beam.frustumCulled = false;
  scene.add(beam);
  return { root, lens, band, beam, screen, centre, power: 0 };
}

export async function createProjectors(scene: Scene, camera: PerspectiveCamera, canvas: HTMLCanvasElement): Promise<Projectors | null> {
  let model: Object3D;
  try {
    model = (await new GLTFLoader().loadAsync(MODEL)).scene;
  } catch {
    return null;
  }
  const units = PROJECTS.map((project, index) => buildUnit(scene, model, project, STANDS[index % STANDS.length] ?? [0, 0]));
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const pressed = new Vector2();
  let active = -1;

  function unitAt(event: PointerEvent): number {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
    return units.findIndex((unit) => raycaster.intersectObject(unit.root, true).length > 0);
  }

  canvas.addEventListener('pointerdown', (event) => pressed.set(event.clientX, event.clientY));
  canvas.addEventListener('pointerup', (event) => {
    if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_SLOP) return;
    const hit = unitAt(event);
    if (hit >= 0) active = active === hit ? -1 : hit;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.buttons !== 0) return;
    canvas.style.cursor = unitAt(event) >= 0 ? 'pointer' : '';
  });

  return {
    watching() {
      const unit = units[active];
      return unit ? { x: unit.centre.x, z: unit.centre.z } : null;
    },
    update(deltaSeconds, night) {
      units.forEach((unit, index) => {
        unit.power = stepToward(unit.power, index === active ? 1 : 0, deltaSeconds, WARM_SECONDS);
        const glow = smoothstep(unit.power);
        if (unit.lens) unit.lens.emissiveIntensity = LENS_GLOW * glow;
        if (unit.band) unit.band.emissiveIntensity = NIGHT_BAND * night + 0.6 * glow;
        unit.beam.visible = unit.screen.visible = glow > 0.001;
        unit.beam.material.opacity = BEAM_OPACITY * glow;
        unit.screen.material.opacity = glow;
        unit.screen.scale.set(1, 0.02 + 0.98 * smoothstep(Math.min(1, unit.power * 1.6)), 1);
      });
    },
  };
}
