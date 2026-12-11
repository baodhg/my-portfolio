import { currentFlow, flowView } from '../flow/summary.ts';

export interface Project {
  id: string;
  title: string;
  accent: string;
  draw(context: CanvasRenderingContext2D): void;
}

export const UI_WIDTH = 1280;
export const UI_HEIGHT = 800;

const FONT = '"Segoe UI", system-ui, sans-serif';
const MONO = '"Cascadia Mono", Consolas, monospace';
const INK = '#0d1117';
const PANEL = '#161b22';
const LINE = '#30363d';
const MUTED = '#8b949e';
const TEXT = '#e6edf3';
const PROGRESS = [1, 1, 0.64, 0.12];

function box(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, fill: string | null, stroke: string | null = null): void {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 2;
    context.stroke();
  }
}

function write(context: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size: number, weight = '400', family = FONT): void {
  context.font = `${weight} ${size}px ${family}`;
  context.fillStyle = color;
  context.fillText(text, x, y);
}

function shell(context: CanvasRenderingContext2D, title: string, accent: string, menu: string[]): void {
  context.textBaseline = 'top';
  context.fillStyle = INK;
  context.fillRect(0, 0, UI_WIDTH, UI_HEIGHT);
  context.fillStyle = PANEL;
  context.fillRect(0, 0, 232, UI_HEIGHT);
  box(context, 28, 28, 36, 36, 10, accent);
  write(context, title, 78, 32, TEXT, 24, '700');
  menu.forEach((entry, index) => {
    const y = 108 + index * 52;
    if (index === 0) box(context, 16, y - 8, 200, 44, 10, `${accent}33`);
    box(context, 32, y + 4, 18, 18, 5, index === 0 ? accent : LINE);
    write(context, entry, 64, y + 2, index === 0 ? TEXT : MUTED, 18, index === 0 ? '600' : '400');
  });
  box(context, 264, 24, 420, 44, 22, PANEL, LINE);
  write(context, 'Search', 290, 35, MUTED, 17);
  box(context, UI_WIDTH - 76, 24, 44, 44, 22, accent);
}

function stat(context: CanvasRenderingContext2D, x: number, label: string, value: string, trend: string, accent: string): void {
  box(context, x, 96, 232, 120, 16, PANEL, LINE);
  write(context, label, x + 20, 114, MUTED, 16);
  write(context, value, x + 20, 142, TEXT, 40, '700');
  write(context, trend, x + 150, 162, accent, 16, '600');
}

function drawQizhub(context: CanvasRenderingContext2D): void {
  const accent = '#7c5cff';
  shell(context, 'QizHub', accent, ['Library', 'Live rooms', 'Question bank', 'Reports', 'Settings']);
  stat(context, 264, 'Quizzes', '128', '+12', accent);
  stat(context, 512, 'Players today', '2,941', '+18%', '#3fb950');
  stat(context, 760, 'Avg. score', '76%', '+4', '#3fb950');
  stat(context, 1008, 'Live rooms', '9', 'now', '#f0883e');
  write(context, 'Continue building', 264, 244, TEXT, 22, '700');
  const tints = ['#2b1f5c', '#123a44', '#4a1f3a', '#3a3214'];
  ['Networking basics', 'TypeScript types', 'Blender shortcuts', 'Lighting physics'].forEach((name, index) => {
    const x = 264 + index * 248;
    box(context, x, 284, 232, 208, 16, PANEL, LINE);
    box(context, x + 14, 298, 204, 104, 10, tints[index] ?? PANEL);
    box(context, x + 30, 326, 74 + index * 22, 48, 10, accent);
    write(context, name, x + 14, 416, TEXT, 18, '600');
    write(context, `${12 + index * 4} questions`, x + 14, 444, MUTED, 15);
    box(context, x + 14, 470, 204, 6, 3, LINE);
    box(context, x + 14, 470, 204 * (0.35 + index * 0.18), 6, 3, accent);
  });
  box(context, 264, 516, 600, 256, 16, PANEL, LINE);
  write(context, 'Question 7 of 16', 288, 536, MUTED, 16);
  write(context, 'Which pass stores baked irradiance?', 288, 564, TEXT, 24, '700');
  ['Diffuse direct + indirect', 'Glossy colour', 'Emission', 'Ambient occlusion'].forEach((answer, index) => {
    const x = 288 + (index % 2) * 284;
    const y = 616 + Math.floor(index / 2) * 68;
    box(context, x, y, 268, 52, 12, index === 0 ? `${accent}55` : INK, index === 0 ? accent : LINE);
    write(context, answer, x + 18, y + 15, TEXT, 17, index === 0 ? '600' : '400');
  });
  box(context, 888, 516, 360, 256, 16, PANEL, LINE);
  write(context, 'Leaderboard', 912, 536, TEXT, 20, '700');
  ['bao', 'linh', 'minh', 'an', 'vy'].forEach((name, index) => {
    const y = 580 + index * 36;
    write(context, `${index + 1}`, 912, y, MUTED, 17, '600', MONO);
    box(context, 944, y - 2, 24, 24, 12, index === 0 ? accent : LINE);
    write(context, name, 980, y, TEXT, 17);
    write(context, `${980 - index * 85}`, 1180, y, index === 0 ? accent : MUTED, 17, '600', MONO);
  });
}

function drawCrm(context: CanvasRenderingContext2D): void {
  const accent = '#2f81f7';
  shell(context, 'CRM', accent, ['Pipeline', 'Customers', 'Orders', 'Shipments', 'Reports']);
  stat(context, 264, 'Open deals', '84', '+7', accent);
  stat(context, 512, 'Revenue', '1.42B', '+11%', '#3fb950');
  stat(context, 760, 'In transit', '312', '-3%', '#f0883e');
  stat(context, 1008, 'On time', '96%', '+1', '#3fb950');
  const stages = [
    { name: 'New', color: '#8b949e', cards: 3 },
    { name: 'Quoted', color: accent, cards: 4 },
    { name: 'Paid', color: '#a371f7', cards: 2 },
    { name: 'Shipping', color: '#f0883e', cards: 3 },
    { name: 'Delivered', color: '#3fb950', cards: 2 },
  ];
  stages.forEach((stage, column) => {
    const x = 264 + column * 198;
    box(context, x, 240, 184, 380, 14, PANEL, LINE);
    box(context, x + 14, 258, 10, 10, 5, stage.color);
    write(context, stage.name, x + 32, 250, TEXT, 17, '600');
    write(context, `${stage.cards}`, x + 150, 250, MUTED, 16, '600', MONO);
    for (let card = 0; card < stage.cards; card += 1) {
      const y = 290 + card * 80;
      box(context, x + 10, y, 164, 68, 10, INK, LINE);
      write(context, `Order #${4120 + column * 17 + card * 3}`, x + 22, y + 10, TEXT, 15, '600');
      write(context, `${(12 + column * 9 + card * 5) * 10} kg`, x + 22, y + 36, MUTED, 14);
      box(context, x + 118, y + 34, 44, 20, 10, `${stage.color}44`);
    }
  });
  box(context, 264, 640, 984, 132, 16, PANEL, LINE);
  write(context, 'Shipments this month', 288, 656, TEXT, 18, '700');
  const points = [38, 52, 44, 70, 62, 88, 76, 94, 82, 108, 96, 118];
  context.beginPath();
  points.forEach((value, index) => {
    const x = 300 + index * 82;
    const y = 760 - value * 0.62;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.strokeStyle = accent;
  context.lineWidth = 4;
  context.stroke();
  points.forEach((value, index) => box(context, 294 + index * 82, 754 - value * 0.62, 12, 12, 6, accent));
}

function drawNetverse(context: CanvasRenderingContext2D): void {
  const accent = '#39d0d8';
  shell(context, 'Netverse', accent, ['Scene', 'Assets', 'Lighting', 'Bake', 'Publish']);
  box(context, 264, 96, 700, 520, 16, '#0a0f16', LINE);
  context.strokeStyle = '#1f2937';
  context.lineWidth = 1;
  for (let line = 0; line <= 10; line += 1) {
    context.beginPath();
    context.moveTo(614 - line * 30, 396 + line * 17);
    context.lineTo(914 - line * 30, 566 + line * 17 - 170);
    context.stroke();
    context.beginPath();
    context.moveTo(314 + line * 30, 566 - line * 17);
    context.lineTo(614 + line * 30, 396 + 170 - line * 17 + 170);
    context.stroke();
  }
  const block = (x: number, y: number, w: number, d: number, h: number, top: string, side: string): void => {
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + w, y - w * 0.56);
    context.lineTo(x + w + d, y - w * 0.56 + d * 0.56);
    context.lineTo(x + d, y + d * 0.56);
    context.closePath();
    context.fillStyle = top;
    context.fill();
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + d, y + d * 0.56);
    context.lineTo(x + d, y + d * 0.56 + h);
    context.lineTo(x, y + h);
    context.closePath();
    context.fillStyle = side;
    context.fill();
    context.beginPath();
    context.moveTo(x + d, y + d * 0.56);
    context.lineTo(x + w + d, y - w * 0.56 + d * 0.56);
    context.lineTo(x + w + d, y - w * 0.56 + d * 0.56 + h);
    context.lineTo(x + d, y + d * 0.56 + h);
    context.closePath();
    context.fillStyle = INK;
    context.fill();
  };
  block(430, 400, 220, 110, 16, '#e6edf3', '#8b949e');
  block(470, 330, 90, 16, 60, '#0b1220', '#111827');
  block(560, 300, 60, 16, 44, '#0b1220', '#111827');
  block(690, 380, 60, 60, 70, accent, '#1b6f74');
  block(360, 470, 70, 70, 90, '#30363d', '#21262d');
  box(context, 284, 116, 148, 36, 18, PANEL, LINE);
  write(context, 'Perspective', 304, 124, MUTED, 16);
  box(context, 284, 560, 220, 36, 18, PANEL, LINE);
  write(context, '60 fps   1.2M tris', 304, 568, accent, 16, '600', MONO);
  box(context, 988, 96, 260, 520, 16, PANEL, LINE);
  write(context, 'Outliner', 1008, 114, TEXT, 20, '700');
  ['room', '  desk', '  monitor', '  pc_case', '  chair', 'lights', '  key', '  neon', 'camera'].forEach((node, index) => {
    const y = 156 + index * 34;
    if (index === 3) box(context, 1000, y - 6, 236, 32, 8, `${accent}33`);
    write(context, node, 1012, y, index === 3 ? TEXT : MUTED, 16, '400', MONO);
  });
  write(context, 'Transform', 1008, 478, TEXT, 18, '700');
  ['X  0.58', 'Y -1.32', 'Z  0.73'].forEach((value, index) => write(context, value, 1012, 512 + index * 28, MUTED, 16, '400', MONO));
  box(context, 264, 636, 984, 136, 16, PANEL, LINE);
  write(context, 'Bake queue', 288, 652, TEXT, 18, '700');
  ['backdrop', 'furniture', 'devices', 'keyboard'].forEach((atlas, index) => {
    const y = 690 + index * 20;
    write(context, atlas, 288, y - 6, MUTED, 15, '400', MONO);
    box(context, 420, y, 720, 8, 4, LINE);
    box(context, 420, y, 720 * (PROGRESS[index] ?? 0), 8, 4, index < 2 ? '#3fb950' : accent);
  });
}

function drawFlow(context: CanvasRenderingContext2D): void {
  const accent = '#39d98a';
  shell(context, 'FLOW', accent, ['Overview', 'Skills', 'Releases', 'Achievements', 'Settings']);
  const summary = currentFlow();
  if (!summary) {
    write(context, 'Fetching live numbers…', 264, 120, MUTED, 22, '600');
    [0, 1, 2, 3].forEach((index) => box(context, 264 + index * 248, 160, 232, 120, 16, PANEL, LINE));
    return;
  }
  const view = flowView(summary);
  view.tiles.forEach((tile, index) => stat(context, 264 + index * 248, tile.label, tile.value, tile.note, index === 0 ? accent : '#58a6ff'));
  box(context, 264, 236, 480, 380, 16, PANEL, LINE);
  write(context, 'Skill sessions', 288, 254, TEXT, 20, '700');
  write(context, view.installs ? `${view.installs} shared installs · 30 days` : 'No shared installs yet', 288, 284, MUTED, 15);
  view.skills.forEach((skill, index) => {
    const y = 322 + index * 40;
    write(context, skill.name, 288, y, TEXT, 16, '400', MONO);
    box(context, 446, y + 2, 220, 16, 6, LINE);
    box(context, 446, y + 2, Math.max(6, 220 * skill.share), 16, 6, accent);
    context.textAlign = 'right';
    write(context, skill.sessions, 722, y, MUTED, 16, '600', MONO);
    context.textAlign = 'left';
  });
  box(context, 768, 236, 480, 380, 16, PANEL, LINE);
  write(context, 'npm downloads per week', 792, 254, TEXT, 20, '700');
  write(context, summary.npm.since ? `since ${summary.npm.since}` : 'no downloads yet', 792, 284, MUTED, 15);
  const bars = view.weeks;
  const room = 432;
  const step = bars.length ? room / bars.length : room;
  bars.forEach((count, index) => {
    const height = view.weekPeak ? Math.max(count ? 3 : 0, (count / view.weekPeak) * 250) : 0;
    box(context, 792 + index * step, 580 - height, Math.max(2, step - 4), height, 3, index === bars.length - 1 ? accent : '#2ea04366');
  });
  box(context, 264, 636, 984, 136, 16, PANEL, LINE);
  write(context, 'Achievements', 288, 652, TEXT, 18, '700');
  if (!view.achievements.length) write(context, 'None recorded yet', 288, 690, MUTED, 16);
  view.achievements.forEach((achievement, index) => {
    const y = 686 + index * 26;
    write(context, achievement.date, 288, y, MUTED, 15, '400', MONO);
    write(context, achievement.title, 420, y, TEXT, 16, '600');
    context.textAlign = 'right';
    write(context, achievement.figure, 1224, y, accent, 16, '600', MONO);
    context.textAlign = 'left';
  });
}

export const PROJECTS: Project[] = [
  { id: 'flow', title: 'FLOW', accent: '#39d98a', draw: drawFlow },
  { id: 'qizhub', title: 'QizHub', accent: '#7c5cff', draw: drawQizhub },
  { id: 'crm', title: 'CRM', accent: '#2f81f7', draw: drawCrm },
  { id: 'netverse', title: 'Netverse', accent: '#39d0d8', draw: drawNetverse },
];
