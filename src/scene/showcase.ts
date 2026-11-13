import { PROJECTS, UI_HEIGHT, UI_WIDTH } from './projectUi.ts';
import type { Project } from './projectUi.ts';

export interface Story {
  id: string;
  title: string;
  accent: string;
  tagline: string;
  role: string;
  stack: string[];
  timeline: string;
  place: string;
}

export const PANEL_WIDTH = 1600;
export const PANEL_HEIGHT = 900;

const DISPLAY = 'Orbitron, "Segoe UI", sans-serif';
const BODY = 'Rajdhani, "Segoe UI", sans-serif';
const MONO = '"Share Tech Mono", Consolas, monospace';
const RADIUS = 64;
const TITLE_ROOM = 700;
const WHITE = '#f4f7ff';
const SOFT = 'rgba(214, 224, 255, 0.72)';

const DETAILS: Record<string, Omit<Story, 'id' | 'title' | 'accent'>> = {
  qizhub: {
    tagline: 'Live quiz rooms for classes and teams',
    role: 'Founder / full-stack',
    stack: ['Next.js', 'NestJS', 'PostgreSQL', 'Redis', 'WebSocket'],
    timeline: '2026 - now',
    place: 'Independent product',
  },
  crm: {
    tagline: 'Orders and shipments in one pipeline',
    role: 'Full-stack engineer',
    stack: ['Go', 'React', 'PostgreSQL', 'Kafka', 'Docker'],
    timeline: '2025 - now',
    place: 'Logistics company, in-house',
  },
  netverse: {
    tagline: 'A network lab you can walk through in 3D',
    role: 'Creator',
    stack: ['three.js', 'Blender', 'TypeScript', 'Cycles', 'GLSL'],
    timeline: '2025 - 2026',
    place: 'FPT University capstone',
  },
};

export const STORIES: Story[] = PROJECTS.map((project) => ({
  id: project.id,
  title: project.title,
  accent: project.accent,
  ...(DETAILS[project.id] ?? { tagline: '', role: '', stack: [], timeline: '', place: '' }),
}));

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const ease = (value: number): number => {
  const t = clamp(value);
  return 1 - (1 - t) ** 3;
};
const bounce = (value: number): number => {
  const t = clamp(value);
  return 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
};

export function thumbnailOf(project: Project): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = UI_WIDTH;
  canvas.height = UI_HEIGHT;
  const context = canvas.getContext('2d');
  if (context) project.draw(context);
  return canvas;
}

function glass(context: CanvasRenderingContext2D, accent: string, lit: number): void {
  context.clearRect(0, 0, PANEL_WIDTH, PANEL_HEIGHT);
  context.beginPath();
  context.roundRect(6, 6, PANEL_WIDTH - 12, PANEL_HEIGHT - 12, RADIUS);
  const body = context.createLinearGradient(0, 0, PANEL_WIDTH, PANEL_HEIGHT);
  body.addColorStop(0, `rgba(34, 40, 62, ${0.3 + 0.48 * lit})`);
  body.addColorStop(1, `rgba(10, 13, 24, ${0.38 + 0.5 * lit})`);
  context.fillStyle = body;
  context.fill();
  const sheen = context.createLinearGradient(0, 0, 0, PANEL_HEIGHT * 0.5);
  sheen.addColorStop(0, `rgba(255, 255, 255, ${0.1 + 0.08 * lit})`);
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = sheen;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = `rgba(255, 255, 255, ${0.3 + 0.25 * lit})`;
  context.stroke();
  context.save();
  context.shadowColor = accent;
  context.shadowBlur = 36 * lit;
  context.globalAlpha = 0.25 + 0.75 * lit;
  context.strokeStyle = accent;
  context.lineWidth = 5;
  const arm = 70;
  for (const [x, y, dx, dy] of [[40, 40, 1, 1], [PANEL_WIDTH - 40, 40, -1, 1], [40, PANEL_HEIGHT - 40, 1, -1], [PANEL_WIDTH - 40, PANEL_HEIGHT - 40, -1, -1]] as const) {
    context.beginPath();
    context.moveTo(x + dx * arm, y);
    context.lineTo(x, y);
    context.lineTo(x, y + dy * arm);
    context.stroke();
  }
  context.restore();
}

function neon(context: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, glow: string, alpha: number): void {
  context.save();
  context.globalAlpha = alpha;
  context.font = `800 ${size}px ${DISPLAY}`;
  context.shadowColor = glow;
  context.shadowBlur = size * 0.5;
  context.fillStyle = glow;
  context.fillText(text, x, y);
  context.shadowBlur = size * 0.16;
  context.fillStyle = color;
  context.fillText(text, x, y);
  context.restore();
}

function label(context: CanvasRenderingContext2D, text: string, x: number, y: number, accent: string, alpha: number): void {
  context.save();
  context.globalAlpha = alpha;
  context.font = `400 26px ${MONO}`;
  context.fillStyle = accent;
  context.fillText(text, x, y);
  context.restore();
}

export function drawIdle(context: CanvasRenderingContext2D, story: Story, index: number): void {
  context.textBaseline = 'top';
  glass(context, story.accent, 0);
  context.textAlign = 'center';
  neon(context, story.title.toUpperCase(), PANEL_WIDTH / 2, PANEL_HEIGHT / 2 - 90, 120, WHITE, story.accent, 0.8);
  context.font = `400 34px ${MONO}`;
  context.fillStyle = SOFT;
  context.fillText(`PROJECT 0${index + 1}  /  TAP THE PROJECTOR`, PANEL_WIDTH / 2, PANEL_HEIGHT / 2 + 70);
  context.textAlign = 'left';
}

export function drawStory(context: CanvasRenderingContext2D, story: Story, index: number, seconds: number, thumbnail: HTMLCanvasElement): void {
  context.textBaseline = 'top';
  context.textAlign = 'left';
  glass(context, story.accent, 1);
  const left = 96;
  label(context, `PROJECT 0${index + 1} / 0${STORIES.length}`, left, 84, story.accent, ease(seconds / 0.4));
  const title = story.title.toUpperCase();
  context.font = `800 132px ${DISPLAY}`;
  const size = Math.min(132, (132 * TITLE_ROOM) / (context.measureText(title).width + 6 * title.length));
  context.font = `800 ${size}px ${DISPLAY}`;
  let x = left;
  [...title].forEach((char, order) => {
    const local = (seconds - 0.2 - order * 0.07) / 0.45;
    const width = context.measureText(char).width;
    if (local > 0) neon(context, char, x, 128 + (132 - size) / 2 - 70 * (1 - bounce(local)), size, WHITE, story.accent, clamp(local * 3));
    x += width + 6;
  });
  const typed = story.tagline.slice(0, Math.floor(clamp((seconds - 0.9) / 1.1) * story.tagline.length));
  context.font = `600 46px ${BODY}`;
  context.fillStyle = SOFT;
  context.fillText(typed + (seconds % 0.7 < 0.35 && typed.length < story.tagline.length ? '_' : ''), left, 300);
  const rows: [string, string][] = [['ROLE', story.role], ['TIMELINE', story.timeline], ['BUILT AT', story.place]];
  rows.forEach(([name, value], order) => {
    const shown = ease((seconds - 1.5 - order * 0.18) / 0.5);
    if (shown <= 0) return;
    const y = 404 + order * 92;
    const slide = 60 * (1 - shown);
    label(context, name, left + slide, y, story.accent, shown);
    context.save();
    context.globalAlpha = shown;
    context.font = `700 44px ${BODY}`;
    context.fillStyle = WHITE;
    context.fillText(value, left + slide, y + 30);
    context.restore();
  });
  label(context, 'STACK', left, 690, story.accent, ease((seconds - 2.1) / 0.4));
  let chipX = left;
  story.stack.forEach((tool, order) => {
    const shown = bounce((seconds - 2.2 - order * 0.1) / 0.4);
    context.font = `700 32px ${BODY}`;
    const width = context.measureText(tool).width + 44;
    if (seconds > 2.2 + order * 0.1) {
      context.save();
      context.globalAlpha = clamp(shown);
      context.translate(chipX + width / 2, 754);
      context.scale(shown, shown);
      context.beginPath();
      context.roundRect(-width / 2, -27, width, 54, 27);
      context.fillStyle = 'rgba(255, 255, 255, 0.08)';
      context.fill();
      context.strokeStyle = story.accent;
      context.lineWidth = 2.5;
      context.shadowColor = story.accent;
      context.shadowBlur = 14;
      context.stroke();
      context.shadowBlur = 0;
      context.fillStyle = WHITE;
      context.textAlign = 'center';
      context.fillText(tool, 0, -17);
      context.restore();
    }
    chipX += width + 14;
  });
  const open = ease((seconds - 0.7) / 0.8);
  if (open > 0) {
    const width = 620;
    const height = (width * UI_HEIGHT) / UI_WIDTH;
    const frameX = PANEL_WIDTH - width - 90;
    const frameY = 150 + 40 * (1 - open);
    context.save();
    context.globalAlpha = open;
    context.shadowColor = story.accent;
    context.shadowBlur = 50;
    context.beginPath();
    context.roundRect(frameX, frameY, width, height, 28);
    context.fillStyle = '#0d1117';
    context.fill();
    context.shadowBlur = 0;
    context.clip();
    context.drawImage(thumbnail, frameX, frameY, width, height);
    const sweep = ((seconds * 0.35) % 1.4) * height;
    const band = context.createLinearGradient(0, frameY + sweep - 90, 0, frameY + sweep);
    band.addColorStop(0, 'rgba(255, 255, 255, 0)');
    band.addColorStop(1, 'rgba(255, 255, 255, 0.14)');
    context.fillStyle = band;
    context.fillRect(frameX, frameY + sweep - 90, width, 90);
    context.restore();
    context.save();
    context.globalAlpha = open;
    context.beginPath();
    context.roundRect(frameX, frameY, width, height, 28);
    context.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    context.lineWidth = 2.5;
    context.stroke();
    context.restore();
    label(context, 'INTERFACE PREVIEW', frameX, frameY + height + 26, story.accent, open);
  }
}
