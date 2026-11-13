import { Box3, CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import type { Object3D } from 'three';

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
const SIZE = 512;
const STREAKS = 110;
const BEADS = 46;
const BEHIND = 0.03;

function scenery(paint: (context: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (context) paint(context);
  return canvas;
}

function blob(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  const fade = context.createRadialGradient(x, y, 0, x, y, radius);
  fade.addColorStop(0, color);
  fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = fade;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function paintDay(context: CanvasRenderingContext2D): void {
  const sky = context.createLinearGradient(0, 0, 0, SIZE);
  sky.addColorStop(0, '#bfe0ff');
  sky.addColorStop(0.55, '#eaf5ff');
  sky.addColorStop(1, '#d9ecd2');
  context.fillStyle = sky;
  context.fillRect(0, 0, SIZE, SIZE);
  blob(context, 400, 90, 260, 'rgba(255, 244, 214, 0.95)');
  const leaves = ['rgba(64, 128, 70, 0.85)', 'rgba(92, 156, 84, 0.8)', 'rgba(44, 104, 62, 0.85)', 'rgba(132, 184, 104, 0.7)'];
  for (let index = 0; index < 34; index += 1) {
    const x = (index * 97) % SIZE;
    const y = 250 + ((index * 61) % 260);
    blob(context, x, y, 46 + ((index * 13) % 50), leaves[index % leaves.length] ?? '#4a8a50');
  }
}

function paintNight(context: CanvasRenderingContext2D): void {
  const sky = context.createLinearGradient(0, 0, 0, SIZE);
  sky.addColorStop(0, '#070b18');
  sky.addColorStop(1, '#141c33');
  context.fillStyle = sky;
  context.fillRect(0, 0, SIZE, SIZE);
  blob(context, 380, 120, 230, 'rgba(255, 168, 74, 0.9)');
  blob(context, 380, 120, 60, 'rgba(255, 236, 200, 1)');
  blob(context, 90, 300, 70, 'rgba(255, 120, 150, 0.5)');
  blob(context, 200, 360, 50, 'rgba(120, 190, 255, 0.45)');
  blob(context, 300, 420, 40, 'rgba(255, 210, 120, 0.45)');
  for (let index = 0; index < 16; index += 1) blob(context, (index * 83) % SIZE, 330 + ((index * 47) % 180), 60, 'rgba(8, 20, 16, 0.8)');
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
  canvas.width = canvas.height = SIZE;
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
  const day = scenery(paintDay);
  const dusk = scenery(paintNight);
  const streaks: Streak[] = Array.from({ length: STREAKS }, () => ({ x: Math.random() * SIZE, offset: Math.random() * SIZE, speed: 520 + Math.random() * 360, length: 26 + Math.random() * 38 }));
  const beads: Bead[] = Array.from({ length: BEADS }, () => ({ x: Math.random() * SIZE, y: Math.random() * SIZE, radius: 1.6 + Math.random() * 3.2, slide: Math.random() < 0.22 ? 14 + Math.random() * 30 : 0 }));
  let clock = 0;
  let painted = -1;

  return {
    update(deltaSeconds, night) {
      if (night < 0.01 && painted === 0) return;
      clock += deltaSeconds;
      context.globalAlpha = 1;
      context.drawImage(day, 0, 0);
      context.globalAlpha = night;
      context.drawImage(dusk, 0, 0);
      context.lineCap = 'round';
      context.strokeStyle = 'rgba(200, 220, 255, 0.42)';
      context.lineWidth = 1.4;
      context.beginPath();
      for (const streak of streaks) {
        const y = ((streak.offset + clock * streak.speed) % (SIZE + streak.length)) - streak.length;
        context.moveTo(streak.x, y);
        context.lineTo(streak.x - streak.length * 0.12, y + streak.length);
      }
      context.stroke();
      for (const bead of beads) {
        const y = (bead.y + clock * bead.slide) % SIZE;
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
