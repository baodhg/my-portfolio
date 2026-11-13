import { Box3, CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import type { Object3D } from 'three';

import { VIEW_HEIGHT, VIEW_WIDTH, paintSkyline } from './skyline.ts';

export interface Weather {
  update(deltaSeconds: number, night: number): void;
}

interface Streak {
  x: number;
  offset: number;
  speed: number;
  length: number;
}

interface Bead {
  x: number;
  y: number;
  radius: number;
  slide: number;
}

const GLASS_NODE = 'window_glass';
const STREAKS = 110;
const BEADS = 46;
const BEHIND = 0.03;

const VIEW_BASE = `${import.meta.env.BASE_URL}view/`;

function rendered(canvas: HTMLCanvasElement, file: string, loaded: () => void): void {
  const image = new Image();
  image.addEventListener('load', () => {
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    loaded();
  });
  image.src = `${VIEW_BASE}${file}`;
}

function scenery(night: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const context = canvas.getContext('2d');
  if (context) paintSkyline(context, night);
  return canvas;
}

export function createWeather(room: Object3D, named: (node: Object3D) => string, focus: Vector3): Weather | null {
  const pane = new Box3();
  room.traverse((node) => {
    if (node instanceof Mesh && named(node).startsWith(GLASS_NODE)) pane.expandByObject(node);
  });
  if (pane.isEmpty()) return null;
  const size = pane.getSize(new Vector3());
  const centre = pane.getCenter(new Vector3());
  const sideways = size.x < size.z;
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const view = new Mesh(new PlaneGeometry(sideways ? size.z : size.x, size.y), new MeshBasicMaterial({ map: texture, toneMapped: false }));
  view.position.copy(centre);
  if (sideways) {
    const out = Math.sign(centre.x - focus.x) || 1;
    view.position.x += out * BEHIND;
    view.rotation.y = (-out * Math.PI) / 2;
  } else {
    const out = Math.sign(centre.z - focus.z) || -1;
    view.position.z += out * BEHIND;
    view.rotation.y = out > 0 ? Math.PI : 0;
  }
  room.add(view);
  const day = scenery(false);
  const dusk = scenery(true);
  let painted = -1;
  const repaint = (): void => {
    painted = -1;
  };
  rendered(day, 'day.jpg', repaint);
  rendered(dusk, 'night.jpg', repaint);
  const streaks: Streak[] = Array.from({ length: STREAKS }, () => ({ x: Math.random() * VIEW_WIDTH, offset: Math.random() * VIEW_HEIGHT, speed: 520 + Math.random() * 360, length: 26 + Math.random() * 38 }));
  const beads: Bead[] = Array.from({ length: BEADS }, () => ({ x: Math.random() * VIEW_WIDTH, y: Math.random() * VIEW_HEIGHT, radius: 1.6 + Math.random() * 3.2, slide: Math.random() < 0.22 ? 14 + Math.random() * 30 : 0 }));
  let clock = 0;

  return {
    update(deltaSeconds, night) {
      if (night < 0.01 && painted === 0) return;
      clock += deltaSeconds;
      context.globalAlpha = 1;
      context.drawImage(day, 0, 0);
      context.globalAlpha = night;
      context.drawImage(dusk, 0, 0);
      if (night < 0.01) {
        context.globalAlpha = 1;
        texture.needsUpdate = true;
        painted = 0;
        return;
      }
      context.lineCap = 'round';
      context.strokeStyle = 'rgba(200, 220, 255, 0.42)';
      context.lineWidth = 1.4;
      context.beginPath();
      for (const streak of streaks) {
        const y = ((streak.offset + clock * streak.speed) % (VIEW_HEIGHT + streak.length)) - streak.length;
        context.moveTo(streak.x, y);
        context.lineTo(streak.x - streak.length * 0.12, y + streak.length);
      }
      context.stroke();
      for (const bead of beads) {
        const y = (bead.y + clock * bead.slide) % VIEW_HEIGHT;
        if (bead.slide > 0) {
          context.strokeStyle = 'rgba(220, 235, 255, 0.16)';
          context.lineWidth = bead.radius * 0.9;
          context.beginPath();
          context.moveTo(bead.x, y - 34);
          context.lineTo(bead.x, y);
          context.stroke();
        }
        context.fillStyle = 'rgba(235, 244, 255, 0.5)';
        context.beginPath();
        context.arc(bead.x, y, bead.radius, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(255, 190, 110, 0.75)';
        context.beginPath();
        context.arc(bead.x + bead.radius * 0.3, y - bead.radius * 0.3, bead.radius * 0.4, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      texture.needsUpdate = true;
      painted = night < 0.01 ? 0 : 1;
    },
  };
}
