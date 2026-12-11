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
export const THUMB_WIDTH = 800;
export const THUMB_HEIGHT = 520;
export const CHIP_HEIGHT = 64;
export const CHIP_ROW = 780;
export const MARGIN = 104;
export const TAG_WIDTH = 384;
export const TAG_HEIGHT = 96;
export const HEADER_WIDTH = 1024;
export const HEADER_HEIGHT = 300;
export const ICE = '#cfe0ff';

export const FONTS = ['700 96px Unbounded', '500 40px Inter', '600 40px Inter', '700 96px Inter', '500 24px "JetBrains Mono"'];

const DISPLAY = 'Unbounded, "Segoe UI", sans-serif';
const BODY = 'Inter, "Segoe UI", sans-serif';
const MONO = '"JetBrains Mono", Consolas, monospace';
const WHITE = '#f6f8ff';
const SOFT = 'rgba(232, 238, 252, 0.82)';
const FAINT = 'rgba(226, 232, 250, 0.56)';
const TITLE_ROOM = 690;
const TITLE_SIZE = 112;
const TILE_TOP = 628;
const TILE_HEIGHT = 118;
const TILE_GAP = 20;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DETAILS: Record<string, Omit<Story, 'id' | 'title' | 'accent'>> = {
  flow: {
    tagline: 'A workflow harness that makes coding agents cheaper and safer.',
    role: 'Creator, maintainer',
    timeline: '2026 to now',
    place: 'Open source on npm',
    stack: ['Node.js', 'Claude Code', 'Codex', 'Cloudflare Workers', 'D1'],
  },
  qizhub: {
    tagline: 'Live quiz rooms for classes and teams.',
    role: 'Founder, full-stack',
    stack: ['Next.js', 'NestJS', 'PostgreSQL', 'Redis', 'WebSocket'],
    timeline: '2026 to now',
    place: 'Independent product',
  },
  crm: {
    tagline: 'Orders and shipments in one pipeline.',
    role: 'Full-stack engineer',
    stack: ['Go', 'React', 'PostgreSQL', 'Kafka', 'Docker'],
    timeline: '2025 to now',
    place: 'Logistics company',
  },
  netverse: {
    tagline: 'A network lab you can walk through in 3D.',
    role: 'Creator',
    stack: ['three.js', 'Blender', 'TypeScript', 'Cycles', 'GLSL'],
    timeline: '2025 to 2026',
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
const ease = (value: number): number => 1 - (1 - clamp(value)) ** 4;
const pair = (value: number): string => String(value).padStart(2, '0');

function tint(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function spaced(context: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number): void {
  let cursor = x;
  for (const char of text) {
    context.fillText(char, cursor, y);
    cursor += context.measureText(char).width + gap;
  }
}

function fadeIn(context: CanvasRenderingContext2D, seconds: number, start: number, paint: (rise: number) => void): void {
  const shown = ease((seconds - start) / 0.9);
  if (shown <= 0) return;
  context.save();
  context.globalAlpha = shown;
  paint(26 * (1 - shown));
  context.restore();
}

function wrapped(context: CanvasRenderingContext2D, text: string, room: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > room) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawHeader(context: CanvasRenderingContext2D, now: Date, index: number, count: number): void {
  context.clearRect(0, 0, HEADER_WIDTH, HEADER_HEIGHT);
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.fillStyle = '#ffffff';
  context.shadowColor = 'rgba(255, 255, 255, 0.55)';
  context.shadowBlur = 26;
  context.font = `700 168px ${DISPLAY}`;
  context.fillText(`${pair(now.getHours())}:${pair(now.getMinutes())}`, HEADER_WIDTH / 2, 186);
  context.shadowBlur = 8;
  context.font = `600 34px ${BODY}`;
  context.fillText(`${DAYS[now.getDay()] ?? ''} ${MONTHS[now.getMonth()] ?? ''} ${now.getDate()}   ·   Projects ${pair(index + 1)} / ${pair(count)}`, HEADER_WIDTH / 2, 262);
  context.shadowBlur = 0;
}

export function drawContent(context: CanvasRenderingContext2D, story: Story, index: number, seconds: number): void {
  context.clearRect(0, 0, PANEL_WIDTH, PANEL_HEIGHT);
  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';
  fadeIn(context, seconds, 0, (rise) => {
    context.fillStyle = ICE;
    context.beginPath();
    context.arc(MARGIN + 9, 112 + rise, 9, 0, Math.PI * 2);
    context.fill();
    context.font = `600 30px ${BODY}`;
    context.fillStyle = WHITE;
    context.fillText('baodhg', MARGIN + 34, 122 + rise);
    const brand = context.measureText('baodhg').width;
    context.font = `500 30px ${BODY}`;
    context.fillStyle = FAINT;
    context.fillText('Projects', MARGIN + 34 + brand + 22, 122 + rise);
    let dot = PANEL_WIDTH - MARGIN;
    for (let order = STORIES.length - 1; order >= 0; order -= 1) {
      const wide = order === index ? 38 : 12;
      dot -= wide;
      context.beginPath();
      context.roundRect(dot, 106 + rise, wide, 12, 6);
      context.fillStyle = order === index ? WHITE : 'rgba(226, 232, 250, 0.32)';
      context.fill();
      dot -= 10;
    }
    context.font = `500 22px ${MONO}`;
    context.fillStyle = FAINT;
    context.textAlign = 'right';
    context.fillText(`${pair(index + 1)} / ${pair(STORIES.length)}`, dot - 14, 120 + rise);
    context.textAlign = 'left';
  });
  fadeIn(context, seconds, 0.15, (rise) => {
    context.font = `500 30px ${BODY}`;
    context.fillStyle = SOFT;
    context.fillText(`Project ${pair(index + 1)}`, MARGIN, 236 + rise);
  });
  const title = story.title;
  context.font = `700 ${TITLE_SIZE}px ${BODY}`;
  const size = Math.min(TITLE_SIZE, (TITLE_SIZE * TITLE_ROOM) / context.measureText(title).width);
  context.font = `700 ${size}px ${BODY}`;
  let x = MARGIN - 4;
  [...title].forEach((char, order) => {
    const shown = ease((seconds - 0.25 - order * 0.055) / 0.8);
    const width = context.measureText(char).width;
    if (shown > 0) {
      context.save();
      context.globalAlpha = shown;
      context.shadowColor = tint(ICE, 0.55);
      context.shadowBlur = 22;
      context.fillStyle = WHITE;
      context.fillText(char, x, 350 + 46 * (1 - shown));
      context.restore();
    }
    x += width - size * 0.02;
  });
  fadeIn(context, seconds, 0.95, (rise) => {
    context.font = `500 36px ${BODY}`;
    context.fillStyle = SOFT;
    wrapped(context, story.tagline, TITLE_ROOM).forEach((line, order) => context.fillText(line, MARGIN, 424 + order * 50 + rise));
  });
  const facts: [string, string][] = [['ROLE', story.role], ['TIMELINE', story.timeline], ['BUILT AT', story.place]];
  const wide = (PANEL_WIDTH - MARGIN * 2 - TILE_GAP * (facts.length - 1)) / facts.length;
  facts.forEach(([name, value], order) => {
    fadeIn(context, seconds, 1.3 + order * 0.14, (rise) => {
      const left = MARGIN + order * (wide + TILE_GAP);
      const top = TILE_TOP + rise;
      context.beginPath();
      context.roundRect(left, top, wide, TILE_HEIGHT, 28);
      const body = context.createLinearGradient(0, top, 0, top + TILE_HEIGHT);
      body.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
      body.addColorStop(0.6, 'rgba(255, 255, 255, 0.08)');
      context.fillStyle = body;
      context.fill();
      context.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      context.lineWidth = 1.5;
      context.stroke();
      context.font = `500 19px ${MONO}`;
      context.fillStyle = FAINT;
      spaced(context, name, left + 30, top + 44, 3);
      context.font = `600 31px ${BODY}`;
      context.fillStyle = WHITE;
      context.fillText(value, left + 30, top + 90);
    });
  });
}

export function chipWidth(context: CanvasRenderingContext2D, text: string): number {
  context.font = `600 28px ${BODY}`;
  return Math.ceil(context.measureText(text).width) + 56;
}

export function drawChip(context: CanvasRenderingContext2D, text: string, accent: string): void {
  const width = context.canvas.width;
  context.clearRect(0, 0, width, CHIP_HEIGHT);
  context.beginPath();
  context.roundRect(2, 2, width - 4, CHIP_HEIGHT - 4, (CHIP_HEIGHT - 4) / 2);
  const body = context.createLinearGradient(0, 0, 0, CHIP_HEIGHT);
  body.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  body.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
  context.fillStyle = body;
  context.fill();
  context.strokeStyle = tint(accent, 0.7);
  context.lineWidth = 2;
  context.stroke();
  context.font = `600 28px ${BODY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = WHITE;
  context.fillText(text, width / 2, CHIP_HEIGHT / 2 + 1);
}

export function drawThumbnail(context: CanvasRenderingContext2D, project: Project): void {
  const ui = document.createElement('canvas');
  ui.width = UI_WIDTH;
  ui.height = UI_HEIGHT;
  const paint = ui.getContext('2d');
  if (paint) project.draw?.(paint);
  context.clearRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  const inset = 10;
  context.save();
  context.beginPath();
  context.roundRect(inset, inset, THUMB_WIDTH - inset * 2, THUMB_HEIGHT - inset * 2, 30);
  context.clip();
  context.drawImage(ui, inset, inset, THUMB_WIDTH - inset * 2, THUMB_HEIGHT - inset * 2);
  const sheen = context.createLinearGradient(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  sheen.addColorStop(0.4, 'rgba(255, 255, 255, 0)');
  context.fillStyle = sheen;
  context.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  context.restore();
  context.beginPath();
  context.roundRect(inset, inset, THUMB_WIDTH - inset * 2, THUMB_HEIGHT - inset * 2, 30);
  context.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  context.lineWidth = 2.5;
  context.stroke();
}

export function drawTag(context: CanvasRenderingContext2D, story: Story, index: number): void {
  context.clearRect(0, 0, TAG_WIDTH, TAG_HEIGHT);
  context.beginPath();
  context.roundRect(4, 4, TAG_WIDTH - 8, TAG_HEIGHT - 8, (TAG_HEIGHT - 8) / 2);
  const pill = context.createLinearGradient(0, 0, 0, TAG_HEIGHT);
  pill.addColorStop(0, 'rgba(246, 248, 255, 0.86)');
  pill.addColorStop(1, 'rgba(222, 228, 244, 0.7)');
  context.fillStyle = pill;
  context.fill();
  context.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = '#5d7fd6';
  context.beginPath();
  context.arc(46, TAG_HEIGHT / 2, 9, 0, Math.PI * 2);
  context.fill();
  context.textBaseline = 'middle';
  context.textAlign = 'left';
  context.font = `600 34px ${BODY}`;
  context.fillStyle = '#1c2233';
  context.fillText(story.title, 72, TAG_HEIGHT / 2 + 2);
  context.textAlign = 'right';
  context.font = `500 22px ${MONO}`;
  context.fillStyle = 'rgba(28, 34, 51, 0.55)';
  context.fillText(pair(index + 1), TAG_WIDTH - 34, TAG_HEIGHT / 2 + 2);
}
