import { AMBER, BODY, CYAN, DISPLAY, GREEN, INK, MONO, MUTED, NUMBER, PINK, SOFT, VIOLET, alpha, font, rr, text, width, type Context } from '../../canvas/paint.ts';
import { RAMP } from './display.ts';
import { COUNTRY_CENTRES, LAND_DOTS, MAP_BOX } from './worldMap.ts';

export interface Wire {
  positions: Float32Array;
  groups: Uint8Array;
  count: number;
}

export interface View {
  eye: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface BlenderData {
  objects: number;
  vertices: number;
  triangles: number;
  materials: number;
  atlases: number;
  maps: number;
  atlasSizes: string;
  exrMB: number;
  glbMB: number;
  preview: boolean;
  wire: Wire | null;
  view: () => View;
}

export interface LiveFeed {
  countries: { country: string; views: number }[];
  events: { name: string; country: string | null; minutesAgo: number; project: string | null }[];
  visitors: number;
  you: { number: number; country?: string | null } | null;
}

export interface RadioView {
  spectrum: Float32Array;
  peaks: Float32Array;
  envelope: Float32Array | null;
  song: number;
  loop: number;
  playing: boolean;
  seed: string;
}

export interface AppFrame {
  t: number;
  since: number;
  detail: number;
  clock: string;
}

export const CONTENT = { w: 1294, h: 883 };
const COUNTRY_NAMES = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const countryName = (code: string | null) => (code ? (COUNTRY_NAMES?.of(code) ?? code) : 'somewhere');
const WITH_ARTICLE = new Set(['US', 'GB', 'NL', 'PH', 'AE', 'CZ', 'DO', 'BS', 'GM', 'CF', 'MV', 'SB', 'KY', 'VG', 'VI', 'FO', 'MH']);
export const inCountry = (code: string | null) => (code ? `${WITH_ARTICLE.has(code) ? 'the ' : ''}${countryName(code)}` : 'somewhere');
const PROJECT_NAMES: Record<string, string> = { flow: 'FLOW', qizhub: 'QizHub', crm: 'the logistics CRM', netverse: 'Netverse' };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = (p: number) => 1 - (1 - p) ** 4;
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

const BL = (w: number, h: number) => {
  const side = 300, tl = 74, status = 22;
  return { vy: 26, vw: w - side, vh: h - 26 - tl - status, ty0: h - status - tl, tw: w - side, tl, side, status };
};
const frameX = (f: number, tw: number) => 20 + (f / 250) * (tw - 40);
const currentFrame = (t: number) => 1 + (Math.floor(t * 24) % 250);

export function blenderStatic(ctx: Context, w: number, h: number, data: BlenderData): void {
  ctx.fillStyle = '#232323';
  ctx.fillRect(0, 0, w, 26);
  let tx = 12;
  for (const m of ['File', 'Edit', 'Render', 'Window', 'Help']) {
    text(ctx, m, tx, 17, font(500, 12, BODY), '#cfcfcf');
    tx += width(ctx, m, font(500, 12, BODY)) + 16;
  }
  tx += 18;
  ['Layout', 'Modeling', 'Sculpting', 'UV Editing', 'Texture Paint', 'Shading', 'Rendering'].forEach((tab, i) => {
    const tw = width(ctx, tab, font(500, 12, BODY)) + 20;
    if (i === 0) {
      rr(ctx, tx, 3, tw, 20, 5);
      ctx.fillStyle = '#474747';
      ctx.fill();
    }
    text(ctx, tab, tx + 10, 17, font(500, 12, BODY), i === 0 ? '#ffffff' : '#a8a8a8');
    tx += tw + 2;
  });
  const { vw, vy, side, status, ty0, tw, tl } = BL(w, h);
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, vy, vw, 26);
  rr(ctx, 8, vy + 4, 104, 18, 4);
  ctx.fillStyle = '#545454';
  ctx.fill();
  text(ctx, 'Object Mode', 16, vy + 17, font(500, 11.5, BODY), '#e6e6e6');
  let hx = 128;
  for (const m of ['View', 'Select', 'Add', 'Object']) {
    text(ctx, m, hx, vy + 17, font(500, 11.5, BODY), '#cfcfcf');
    hx += width(ctx, m, font(500, 11.5, BODY)) + 14;
  }
  ['wire', 'solid', 'material', 'rendered'].forEach((_, i) => {
    rr(ctx, vw - 112 + i * 25, vy + 4, 22, 18, 4);
    ctx.fillStyle = i === 0 ? '#4772b3' : '#545454';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(vw - 101 + i * 25, vy + 13, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#eaeaea';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (i > 0) {
      ctx.fillStyle = ['', '#bdbdbd', '#d98bb0', '#e9e9e9'][i] ?? '#bdbdbd';
      ctx.fill();
    }
  });
  const sx = w - side;
  ctx.fillStyle = '#282828';
  ctx.fillRect(sx, 26, side, h - 26 - status);
  ctx.fillStyle = '#1d1d1d';
  ctx.fillRect(sx, 26, 1, h - 26);
  ctx.fillStyle = '#303030';
  ctx.fillRect(sx, 26, side, 24);
  text(ctx, 'Outliner', sx + 12, 42, font(600, 12, BODY), '#e0e0e0');
  const tree: [number, string, string][] = [[0, 'Scene Collection', '#e0e0e0'], [1, 'room', '#cfcfcf'], [2, 'backdrop · walls · window', '#9a9a9a'], [1, 'furniture', '#cfcfcf'], [2, 'desk · chair · pc_case · neon_sign', '#9a9a9a'], [1, 'devices', '#cfcfcf'], [2, 'curved_monitor · macbook · iphone', '#9a9a9a'], [1, 'keyboard', '#cfcfcf'], [1, 'github_wall', '#cfcfcf'], [1, 'mascot · projectors', '#cfcfcf']];
  tree.forEach(([depth, name, color], i) => {
    const ty = 66 + i * 20;
    if (i % 2) {
      ctx.fillStyle = '#2c2c2c';
      ctx.fillRect(sx, ty - 14, side, 20);
    }
    const ix = sx + 12 + depth * 16;
    rr(ctx, ix, ty - 10, 11, 11, 2);
    ctx.fillStyle = depth === 0 ? '#e0e0e0' : depth === 1 ? '#f0a34b' : '#6c8fd1';
    ctx.fill();
    text(ctx, name, ix + 18, ty, font(500, 11.5, BODY), color);
  });
  const py = 66 + tree.length * 20 + 8;
  ctx.fillStyle = '#303030';
  ctx.fillRect(sx, py, side, 24);
  text(ctx, 'Render Properties', sx + 12, py + 16, font(600, 12, BODY), '#e0e0e0');
  const props: [string, string][] = [['Render Engine', 'Cycles'], ['Device', 'CPU'], ['Bake', data.preview ? 'Preview bake' : 'Full bake'], ['Denoise', 'OpenImageDenoise'], ['View Transform', 'AgX'], ['Lightmaps', `${data.atlases} atlases · day + night`], ['Atlas Size', data.atlasSizes], ['EXR Maps', `${data.maps} · ${data.exrMB.toFixed(1)} MB`], ['Scene GLB', `${data.glbMB.toFixed(1)} MB`], ['Materials', String(data.materials)]];
  props.forEach(([k, v], i) => {
    const ty = py + 44 + i * 26;
    text(ctx, k, sx + 120, ty, font(500, 11.5, BODY), '#a8a8a8', 'right');
    rr(ctx, sx + 130, ty - 14, side - 142, 20, 4);
    ctx.fillStyle = '#3d3d3d';
    ctx.fill();
    text(ctx, v, sx + 140, ty, font(500, 11.5, BODY), '#e8e8e8');
  });
  ctx.fillStyle = '#1f1f1f';
  ctx.fillRect(0, ty0, tw, tl);
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, ty0, tw, 22);
  let px = 12;
  for (const m of ['Playback', 'Keying', 'View', 'Marker']) {
    text(ctx, m, px, ty0 + 15, font(500, 11.5, BODY), '#cfcfcf');
    px += width(ctx, m, font(500, 11.5, BODY)) + 14;
  }
  for (const [label, value, x] of [['Start', '1', tw - 250], ['End', '250', tw - 160]] as const) {
    text(ctx, label, x, ty0 + 15, font(500, 11, BODY), '#a8a8a8', 'right');
    rr(ctx, x + 6, ty0 + 3, 56, 16, 4);
    ctx.fillStyle = '#3d3d3d';
    ctx.fill();
    text(ctx, value, x + 34, ty0 + 15, font(500, 11, BODY), '#e8e8e8', 'center');
  }
  for (let f = 0; f <= 250; f += 10) {
    const x = frameX(f, tw);
    ctx.fillStyle = f % 50 === 0 ? '#4a4a4a' : '#2c2c2c';
    ctx.fillRect(x, ty0 + 22, 1, tl - 22);
    if (f % 50 === 0) text(ctx, String(f), x + 3, ty0 + 34, font(500, 10, BODY), '#8a8a8a');
  }
  for (const f of [1, 48, 96, 144, 192, 250]) {
    const x = frameX(f, tw), y = ty0 + 52;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.fillStyle = '#e8c04a';
    ctx.fill();
  }
  ctx.fillStyle = '#181818';
  ctx.fillRect(0, h - status, w, status);
  text(ctx, `Baked ${data.maps} / ${data.maps} lightmaps · exported scene.glb ${data.glbMB.toFixed(1)} MB`, 12, h - 7, font(500, 11, BODY), '#b8b8b8');
  text(ctx, '5.2.0', w - 12, h - 7, font(500, 11, BODY), '#8a8a8a', 'right');
}

const COLORS = ['#2a3758', PINK, CYAN];
const STRENGTH = [0.6, 0.55, 0.36];
const FADE = [1, 0.7, 0.42];

export function blenderFrame(ctx: Context, w: number, h: number, data: BlenderData, frame: AppFrame): void {
  const { vy, vw, vh, ty0, tw, tl } = BL(w, h);
  const top = vy + 26, height = vh - 26;
  const g = ctx.createLinearGradient(0, top, 0, top + height);
  g.addColorStop(0, '#15171d');
  g.addColorStop(1, '#0b0c10');
  ctx.fillStyle = g;
  ctx.fillRect(0, top, vw, height);
  const view = data.view();
  const [ex, ey, ez] = view.eye;
  const fx0 = view.target[0] - ex, fy0 = view.target[1] - ey, fz0 = view.target[2] - ez;
  const fl = Math.hypot(fx0, fy0, fz0) || 1;
  const fx = fx0 / fl, fy = fy0 / fl, fz = fz0 / fl;
  let rx = -fz, rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const focal = (height / 2) / Math.tan(view.fov / 2);
  const cx = vw / 2, cy = top + height / 2;
  const wire = data.wire;
  if (wire) {
    const paths = Array.from({ length: 9 }, () => new Path2D());
    const pos = wire.positions;
    for (let i = 0; i < wire.count; i += frame.detail) {
      const o = i * 6;
      const ax = (pos[o] ?? 0) - ex, ay = (pos[o + 1] ?? 0) - ey, az = (pos[o + 2] ?? 0) - ez;
      const bx = (pos[o + 3] ?? 0) - ex, by = (pos[o + 4] ?? 0) - ey, bz = (pos[o + 5] ?? 0) - ez;
      const za = ax * fx + ay * fy + az * fz, zb = bx * fx + by * fy + bz * fz;
      if (za < 0.3 || zb < 0.3) continue;
      const sa = focal / za, sb = focal / zb;
      const x1 = cx + (ax * rx + az * rz) * sa, y1 = cy - (ax * ux + ay * uy + az * uz) * sa;
      const x2 = cx + (bx * rx + bz * rz) * sb, y2 = cy - (bx * ux + by * uy + bz * uz) * sb;
      if ((x1 < 0 && x2 < 0) || (x1 > vw && x2 > vw) || (y1 < top && y2 < top) || (y1 > top + height && y2 > top + height)) continue;
      if (Math.abs(x2 - x1) + Math.abs(y2 - y1) < 1.1) continue;
      const z = (za + zb) / 2;
      const p = paths[(wire.groups[i] ?? 2) * 3 + (z < 9 ? 0 : z < 14 ? 1 : 2)];
      p?.moveTo(x1, y1);
      p?.lineTo(x2, y2);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, vw, height);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.75;
    for (const gi of [0, 2, 1]) {
      for (let d = 0; d < 3; d++) {
        ctx.strokeStyle = alpha(COLORS[gi] ?? CYAN, (STRENGTH[gi] ?? 0.4) * (FADE[d] ?? 1));
        const path = paths[gi * 3 + d];
        if (path) ctx.stroke(path);
      }
    }
    ctx.restore();
  } else {
    text(ctx, 'READING SCENE GEOMETRY…', cx, cy, font(500, 11, MONO), MUTED, 'center', 1.4);
  }
  text(ctx, 'User Perspective', 14, top + 22, font(500, 12, BODY), '#dcdcdc');
  text(ctx, `(${currentFrame(frame.t)}) Scene Collection | room`, 14, top + 38, font(500, 12, BODY), '#9a9a9a');
  const live = 'LIVE · MIRRORS YOUR CAMERA';
  const lw = width(ctx, live, font(500, 10, MONO), 1) + 34;
  rr(ctx, vw / 2 - lw / 2, top + 12, lw, 22, 11);
  ctx.fillStyle = 'rgba(53,214,255,0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(53,214,255,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const beat = 0.5 + 0.5 * Math.cos(frame.t * Math.PI * 1.6);
  ctx.beginPath();
  ctx.arc(vw / 2 - lw / 2 + 13, top + 23, 3.5 + beat * 3, 0, Math.PI * 2);
  ctx.fillStyle = alpha(CYAN, 0.25 * (1 - beat));
  ctx.fill();
  ctx.beginPath();
  ctx.arc(vw / 2 - lw / 2 + 13, top + 23, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = CYAN;
  ctx.fill();
  text(ctx, live, vw / 2 - lw / 2 + 24, top + 27, font(500, 10, MONO), '#bfefff', 'left', 1);
  const gx = vw - 52, gy = top + 56;
  ctx.beginPath();
  ctx.arc(gx, gy, 36, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fill();
  const axes = ([[[1, 0, 0], '#ff3352', 'X'], [[0, 0, -1], '#8bdc00', 'Y'], [[0, 1, 0], '#2890ff', 'Z']] as const).flatMap(([a, c, l]) => [{ a, c, l, positive: true }, { a: [-a[0], -a[1], -a[2]] as const, c, l, positive: false }]);
  const projected = axes.map(({ a, c, l, positive }) => ({ x: (a[0] * rx + a[2] * rz) * 26, y: -(a[0] * ux + a[1] * uy + a[2] * uz) * 26, depth: -(a[0] * fx + a[1] * fy + a[2] * fz), c, l, positive }));
  projected.sort((p, q) => p.depth - q.depth);
  for (const axis of projected) {
    if (axis.positive) {
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + axis.x, gy + axis.y);
      ctx.strokeStyle = axis.c;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(gx + axis.x, gy + axis.y, axis.positive ? 8 : 6.5, 0, Math.PI * 2);
    ctx.fillStyle = axis.positive ? axis.c : alpha(axis.c, 0.35);
    ctx.fill();
    if (!axis.positive) {
      ctx.strokeStyle = axis.c;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else text(ctx, axis.l, gx + axis.x, gy + axis.y + 3.6, font(700, 10, BODY), '#111', 'center');
  }
  ([['Objects', data.objects], ['Vertices', data.vertices], ['Triangles', data.triangles]] as const).forEach(([k, v], i) => {
    text(ctx, k, 14, top + height - 47 + i * 17, font(500, 12, BODY), '#cfcfcf');
    text(ctx, NUMBER.format(v), 104, top + height - 47 + i * 17, font(500, 12, BODY), '#ffffff');
  });
  const current = currentFrame(frame.t), x = frameX(current, tw);
  rr(ctx, tw - 64, ty0 + 3, 52, 16, 4);
  ctx.fillStyle = '#3d3d3d';
  ctx.fill();
  text(ctx, String(current), tw - 38, ty0 + 15, font(600, 11, BODY), '#ffffff', 'center');
  ctx.fillStyle = '#4772b3';
  ctx.fillRect(x - 0.75, ty0 + 22, 1.5, tl - 22);
  const label = String(current), lbw = width(ctx, label, font(600, 10.5, BODY)) + 12;
  rr(ctx, x - lbw / 2, ty0 + 24, lbw, 15, 4);
  ctx.fill();
  text(ctx, label, x, ty0 + 35, font(600, 10.5, BODY), '#ffffff', 'center');
}

let dots: Int16Array | null = null;
function landDots(): Int16Array {
  if (dots) return dots;
  const raw = Uint8Array.from(atob(LAND_DOTS), (c) => c.charCodeAt(0));
  dots = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  return dots;
}

const AUD = { ...MAP_BOX, px: CONTENT.w - 24 - 360, fy: MAP_BOX.my + MAP_BOX.mh + 18, fw: CONTENT.w - 48 };
const HOME = COUNTRY_CENTRES.VN ?? [739.4, 349.6];

export function audienceStatic(ctx: Context, w: number, h: number): void {
  const { mx, my, mw, mh, px, fy, fw } = AUD;
  const fh = h - fy - 24;
  ctx.fillStyle = '#0a0c12';
  ctx.fillRect(0, 0, w, h);
  rr(ctx, mx, my, mw, mh, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.stroke();
  const land = landDots();
  const field = new Path2D();
  for (let i = 0; i < land.length; i += 2) {
    const x = land[i] ?? 0, y = land[i + 1] ?? 0;
    field.moveTo(x + 1.5, y);
    field.arc(x, y, 1.5, 0, Math.PI * 2);
  }
  ctx.fillStyle = '#25304a';
  ctx.fill(field);
  text(ctx, 'VISITORS BY COUNTRY · LIVE', mx + 20, my + 24, font(500, 11, MONO), MUTED, 'left', 1.6);
  rr(ctx, px, my, 360, mh, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.stroke();
  text(ctx, 'VIEWS', px + 24, my + 134, font(500, 10, MONO), MUTED, 'left', 1.4);
  text(ctx, 'VISITORS', px + 202, my + 134, font(500, 10, MONO), MUTED, 'left', 1.4);
  rr(ctx, px + 22, my + 160, 316, 96, 14);
  const yg = ctx.createLinearGradient(px, 0, px + 340, 0);
  yg.addColorStop(0, alpha(PINK, 0.22));
  yg.addColorStop(1, alpha(VIOLET, 0.12));
  ctx.fillStyle = yg;
  ctx.fill();
  text(ctx, 'YOU', px + 40, my + 186, font(500, 10, MONO), '#ffc2d9', 'left', 1.4);
  rr(ctx, mx, fy, fw, fh, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.stroke();
  text(ctx, 'LIVE SIGNALS', mx + 20, fy + 28, font(500, 11, MONO), MUTED, 'left', 1.6);
  text(ctx, 'ANONYMOUS · COUNTRY ONLY', mx + 138, fy + 28, font(500, 9, MONO), alpha(MUTED, 0.7), 'left', 1.2);
}

const quad = (p0: readonly number[], c: readonly number[], p1: readonly number[], s: number): [number, number] => [(1 - s) ** 2 * (p0[0] ?? 0) + 2 * (1 - s) * s * (c[0] ?? 0) + s * s * (p1[0] ?? 0), (1 - s) ** 2 * (p0[1] ?? 0) + 2 * (1 - s) * s * (c[1] ?? 0) + s * s * (p1[1] ?? 0)];
const SIGNAL_COLORS = [PINK, CYAN, VIOLET, GREEN, AMBER];

export function eventLine(event: LiveFeed['events'][number]): string {
  const who = event.country ? `Someone in ${inCountry(event.country)}` : 'Someone';
  if (event.name === 'enter_room') return `${who} entered the room`;
  if (event.name === 'project_open') return `${who} opened ${event.project ? (PROJECT_NAMES[event.project] ?? 'a project') : 'a project'}`;
  if (event.name === 'mode_change') return `${who} switched the lights`;
  return `${who} followed a link`;
}

export function audienceFrame(ctx: Context, _w: number, h: number, feed: LiveFeed | null, frame: AppFrame): void {
  const { mx, my, mh, px, fy, fw } = AUD;
  const fh = h - fy - 24;
  const intro = easeOut(clamp((frame.t - frame.since) / 1.4));
  const countries = (feed?.countries ?? []).filter((row) => COUNTRY_CENTRES[row.country]);
  const max = Math.max(1, ...countries.map((row) => row.views));
  const views = (feed?.countries ?? []).reduce((sum, row) => sum + row.views, 0);
  countries.forEach((row, k) => {
    const at = COUNTRY_CENTRES[row.country];
    if (!at || row.country === 'VN') return;
    const lift = Math.min(160, Math.hypot(HOME[0] - at[0], HOME[1] - at[1]) * 0.35);
    const control = [(at[0] + HOME[0]) / 2, Math.min(at[1], HOME[1]) - lift];
    ctx.beginPath();
    ctx.moveTo(at[0], at[1]);
    ctx.quadraticCurveTo(control[0] ?? 0, control[1] ?? 0, HOME[0], HOME[1]);
    ctx.strokeStyle = alpha(CYAN, 0.22);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const head = ((frame.t * 0.42 + k * 0.37) % 1) * 1.25, tail = head - 0.32;
    ctx.beginPath();
    for (let s = Math.max(0, tail); s <= Math.min(1, head); s += 0.01) {
      const [x, y] = quad(at, control, HOME, s);
      if (s === Math.max(0, tail)) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const a = quad(at, control, HOME, clamp(tail)), b = quad(at, control, HOME, clamp(head));
    const grad = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
    grad.addColorStop(0, alpha(CYAN, 0));
    grad.addColorStop(1, alpha(PINK, 0.95));
    ctx.strokeStyle = grad;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    if (head <= 1) {
      ctx.beginPath();
      ctx.arc(b[0], b[1], 2.6, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
  });
  countries.forEach((row, k) => {
    const at = COUNTRY_CENTRES[row.country];
    if (!at) return;
    const r = 5 + 14 * Math.sqrt(row.views / max);
    for (let ring = 0; ring < 2; ring++) {
      const phase = (frame.t / 2.6 + k * 0.29 + ring * 0.5) % 1;
      ctx.beginPath();
      ctx.arc(at[0], at[1], r * (0.8 + phase * 2.2), 0, Math.PI * 2);
      ctx.strokeStyle = alpha(PINK, 0.55 * (1 - phase));
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    const halo = ctx.createRadialGradient(at[0], at[1], 0, at[0], at[1], r * 2);
    halo.addColorStop(0, alpha(PINK, 0.9));
    halo.addColorStop(1, alpha(PINK, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(at[0], at[1], r * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(at[0], at[1], 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    const left = row.country === 'VN';
    text(ctx, `${row.country} · ${row.views}`, left ? at[0] - r * 2 - 8 : at[0] + r + 8, left ? at[1] + 4 : at[1] - r - 4, font(600, 12, MONO), INK, left ? 'right' : 'left');
  });
  const beacon = (frame.t % 2) / 2;
  ctx.beginPath();
  ctx.arc(HOME[0], HOME[1], 9 + beacon * 16, 0, Math.PI * 2);
  ctx.strokeStyle = alpha(CYAN, 0.7 * (1 - beacon));
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(HOME[0], HOME[1], 9, 0, Math.PI * 2);
  ctx.strokeStyle = CYAN;
  ctx.stroke();
  text(ctx, 'THE ROOM · HO CHI MINH CITY', HOME[0], HOME[1] + 60, font(500, 10, MONO), CYAN, 'center', 1.2);
  const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(frame.t * Math.PI * 1.4));
  rr(ctx, px + 22, my + 22, 78, 24, 12);
  ctx.fillStyle = 'rgba(61,220,151,0.12)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px + 36, my + 34, 4, 0, Math.PI * 2);
  ctx.fillStyle = feed ? alpha(GREEN, blink) : alpha(MUTED, 0.6);
  ctx.fill();
  text(ctx, feed ? 'LIVE' : 'OFFLINE', px + 46, my + 38, font(600, 11, MONO), feed ? '#9ff0c8' : MUTED, 'left', 1.4);
  text(ctx, NUMBER.format(Math.round(views * intro)), px + 22, my + 112, font(700, 54, DISPLAY), INK);
  text(ctx, NUMBER.format(Math.round((feed?.visitors ?? 0) * intro)), px + 200, my + 112, font(700, 54, DISPLAY), CYAN);
  const you = feed?.you;
  text(ctx, you ? `Visitor #${NUMBER.format(you.number)}` : 'Visitor', px + 40, my + 216, font(700, 24, BODY), INK);
  text(ctx, `${you?.country ? `${countryName(you.country)} · ` : ''}${frame.clock} your time`, px + 40, my + 240, font(500, 13, BODY), SOFT);
  (feed?.countries ?? []).slice(0, 8).forEach((row, i) => {
    const ty = my + 292 + i * 40;
    if (ty + 20 > my + mh) return;
    text(ctx, row.country, px + 22, ty, font(700, 12, MONO), INK);
    text(ctx, countryName(row.country), px + 56, ty, font(500, 13, BODY), SOFT);
    text(ctx, String(row.views), px + 338, ty, font(600, 13, BODY), INK, 'right');
    rr(ctx, px + 22, ty + 10, 316, 5, 2.5);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
    const grow = easeOut(clamp((frame.t - frame.since - 0.2 - i * 0.12) / 1.1));
    rr(ctx, px + 22, ty + 10, Math.max(5, 316 * (row.views / Math.max(1, views)) * grow), 5, 2.5);
    ctx.fillStyle = i === 0 ? PINK : CYAN;
    ctx.fill();
  });
  const events = feed?.events ?? [];
  if (events.length === 0) {
    text(ctx, feed ? 'No visitors yet. You are the first today.' : 'Waiting for the live feed…', mx + 20, fy + 70, font(500, 14, BODY), MUTED);
    return;
  }
  const step = 3.4, tick = Math.floor(frame.t / step), move = easeInOut(clamp((frame.t % step) / 0.7));
  const slot = (k: number) => [mx + 20 + (k % 2) * (fw / 2), fy + 66 + Math.floor(k / 2) * 44] as const;
  ctx.save();
  rr(ctx, mx + 1, fy + 40, fw - 2, fh - 41, 15);
  ctx.clip();
  for (let k = -1; k < 3; k++) {
    const index = ((tick - k) % events.length + events.length) % events.length;
    const event = events[index];
    if (!event) continue;
    const from = k < 0 ? [slot(0)[0], slot(0)[1] - 30] : slot(k), to = slot(Math.min(k + 1, 4));
    const x = (from[0] ?? 0) + ((to[0] ?? 0) - (from[0] ?? 0)) * move, y = (from[1] ?? 0) + ((to[1] ?? 0) - (from[1] ?? 0)) * move;
    ctx.globalAlpha = k < 0 ? move : 1;
    const color = SIGNAL_COLORS[index % SIGNAL_COLORS.length] ?? CYAN;
    ctx.beginPath();
    ctx.arc(x + 5, y - 5, 8, 0, Math.PI * 2);
    ctx.fillStyle = alpha(color, 0.18);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 5, y - 5, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    text(ctx, eventLine(event), x + 20, y, font(500, 14, BODY), INK);
    text(ctx, event.minutesAgo < 1 ? 'now' : event.minutesAgo < 60 ? `${event.minutesAgo} min` : `${Math.round(event.minutesAgo / 60)} h`, x + fw / 2 - 40, y, font(500, 12, MONO), MUTED, 'right');
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

const RADIO_SKY: Map<number, HTMLCanvasElement> = new Map();
let sunSprites: { sun: HTMLCanvasElement; halo: HTMLCanvasElement } | null = null;
let playHalo: HTMLCanvasElement | null = null;
let bloom: HTMLCanvasElement | null = null;
const sprite = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });

function skyLayer(r: number): HTMLCanvasElement {
  const cached = RADIO_SKY.get(r);
  if (cached) return cached;
  const c = sprite(r * 2, r * 2), x = c.getContext('2d');
  if (x) {
    const sky = x.createLinearGradient(0, 0, 0, r * 2);
    sky.addColorStop(0, '#12062a');
    sky.addColorStop(0.55, '#3a0f55');
    sky.addColorStop(1, '#09040f');
    x.fillStyle = sky;
    x.fillRect(0, 0, r * 2, r * 2);
  }
  RADIO_SKY.set(r, c);
  return c;
}

function sun(r: number): { sun: HTMLCanvasElement; halo: HTMLCanvasElement } {
  if (sunSprites) return sunSprites;
  const R = Math.ceil(r * 0.46 * 1.04), disc = sprite(R * 2, R * 2), s = disc.getContext('2d');
  if (s) {
    const g = s.createLinearGradient(0, 0, 0, R * 2);
    g.addColorStop(0, '#ffd36e');
    g.addColorStop(1, PINK);
    s.beginPath();
    s.arc(R, R, R, 0, Math.PI * 2);
    s.fillStyle = g;
    s.fill();
  }
  const H2 = Math.ceil(R * 1.7), halo = sprite(H2 * 2, H2 * 2), h = halo.getContext('2d');
  if (h) {
    const rg = h.createRadialGradient(H2, H2, R * 0.8, H2, H2, H2);
    rg.addColorStop(0, alpha(PINK, 0.5));
    rg.addColorStop(1, alpha(PINK, 0));
    h.fillStyle = rg;
    h.fillRect(0, 0, H2 * 2, H2 * 2);
  }
  sunSprites = { sun: disc, halo };
  return sunSprites;
}

export function radioStatic(ctx: Context, w: number, h: number, seed: string, bpm: number, key: string): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#120a24');
  bg.addColorStop(1, '#05060b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const px = w * 0.64, top = 120;
  text(ctx, 'NOW PLAYING', px, top, font(500, 11, MONO), MUTED, 'left', 1.8);
  text(ctx, 'Neon Desk', px, top + 56, font(700, 44, DISPLAY), INK);
  text(ctx, 'baodhg FM · generated live in your browser', px, top + 88, font(500, 15, BODY), SOFT);
  let chip = px;
  for (const [label, color] of [[`${bpm} BPM`, CYAN], [key, VIOLET], [`seed ${seed}`, PINK]] as const) {
    const cw = width(ctx, label, font(600, 12, MONO)) + 24;
    rr(ctx, chip, top + 108, cw, 28, 14);
    ctx.fillStyle = alpha(color, 0.12);
    ctx.fill();
    ctx.strokeStyle = alpha(color, 0.45);
    ctx.stroke();
    text(ctx, label, chip + 12, top + 127, font(600, 12, MONO), color);
    chip += cw + 10;
  }
  const wy = top + 190, wh = 70, by = wy + wh + 90, bx0 = px + (w - px - 60) / 2;
  ctx.fillStyle = INK;
  const tri = (x: number, y: number, s: number, dir: number) => {
    ctx.beginPath();
    ctx.moveTo(x - dir * s * 0.5, y - s * 0.6);
    ctx.lineTo(x + dir * s * 0.6, y);
    ctx.lineTo(x - dir * s * 0.5, y + s * 0.6);
    ctx.closePath();
    ctx.fill();
  };
  tri(bx0 - 92, by, 14, -1);
  tri(bx0 - 104, by, 14, -1);
  tri(bx0 + 92, by, 14, 1);
  tri(bx0 + 104, by, 14, 1);
  text(ctx, 'Synthesized with Web Audio — oscillators, no samples, no licences.', px, by + 80, font(500, 13, BODY), MUTED);
  text(ctx, 'A new melody every day.', px, by + 100, font(500, 13, BODY), MUTED);
  text(ctx, 'NEON DESK', w * 0.34, h * 0.43 + 320, font(700, 12, MONO), alpha('#ffffff', 0.4), 'center', 6);
}

export function radioButton(w: number, h: number): { x: number; y: number; r: number } {
  const px = w * 0.64, top = 120, ww = w - px - 60;
  void h;
  return { x: px + ww / 2, y: top + 190 + 70 + 90, r: 40 };
}

function disc(ctx: Context, cx: number, cy: number, r: number, t: number, kick: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(skyLayer(r), cx - r, cy - r);
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 2; k++) {
    const stars = new Path2D();
    for (let i = k; i < 26; i += 2) stars.rect(cx - r + ((i * 97.3) % (2 * r)), cy - r + ((i * 53.9) % (r * 0.9)), 1.4, 1.4);
    ctx.globalAlpha = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.1 + k * Math.PI));
    ctx.fill(stars);
  }
  ctx.globalAlpha = 1;
  const sunY = cy - r * 0.12, sunR = r * 0.46 * (1 + kick * 0.03), sprites = sun(r);
  ctx.globalAlpha = 0.5 + kick * 0.5;
  ctx.drawImage(sprites.halo, cx - sprites.halo.width / 2, sunY - sprites.halo.height / 2);
  ctx.globalAlpha = 1;
  ctx.drawImage(sprites.sun, cx - sunR, sunY - sunR, sunR * 2, sunR * 2);
  ctx.fillStyle = '#2a0c45';
  const drift = (t * 0.35) % 1, spacing = r * 0.07;
  for (let i = -1; i < 7; i++) {
    const y = cy - r * 0.1 + (i + drift) * spacing;
    const k = clamp((y - (cy - r * 0.12)) / (r * 0.5));
    if (k > 0) ctx.fillRect(cx - r, y, r * 2, 1 + k * 9);
  }
  const horizon = cy + r * 0.18;
  ctx.fillStyle = '#0b0518';
  ctx.fillRect(cx - r, horizon, r * 2, r);
  const line = ctx.createLinearGradient(0, horizon - 2, 0, horizon + 6);
  line.addColorStop(0, alpha(PINK, 0));
  line.addColorStop(0.4, alpha(PINK, 0.8));
  line.addColorStop(1, alpha(PINK, 0));
  ctx.fillStyle = line;
  ctx.fillRect(cx - r, horizon - 2, r * 2, 8);
  ctx.strokeStyle = alpha(CYAN, 0.75);
  ctx.lineWidth = 1.2;
  const rays = new Path2D();
  for (let i = -10; i <= 10; i++) {
    rays.moveTo(cx + i * 6, horizon);
    rays.lineTo(cx + i * 40, cy + r);
  }
  ctx.stroke(rays);
  const scroll = (t * 0.9) % 1, near = new Path2D(), far = new Path2D();
  for (let j = 0; j < 10; j++) {
    const s = (j + scroll) / 10, yy = horizon + r * 0.95 * s ** 2.2, p = s < 0.33 ? far : near;
    p.moveTo(cx - r, yy);
    p.lineTo(cx + r, yy);
  }
  ctx.globalAlpha = 0.45;
  ctx.stroke(far);
  ctx.globalAlpha = 1;
  ctx.stroke(near);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = alpha('#ffffff', 0.18 + kick * 0.3);
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function radioFrame(ctx: Context, w: number, h: number, radio: RadioView, frame: AppFrame): void {
  const spectrum = radio.spectrum, bins = spectrum.length;
  const cx = w * 0.34, cy = h * 0.43, r = 150;
  let kick = 0;
  for (let i = 2; i < 12; i++) kick += spectrum[i] ?? 0;
  kick = clamp((kick / 10 - 0.45) * 2.2);
  const groups = 16, ring = Array.from({ length: groups }, () => new Path2D());
  for (let i = 0; i < bins; i++) {
    const len = 8 + (spectrum[i] ?? 0) * 118, inner = r + 14, p = ring[Math.floor((i / bins) * groups)];
    for (const side of [-1, 1]) {
      const a = -Math.PI / 2 + side * ((Math.PI * (i + 0.5)) / bins), c = Math.cos(a), s = Math.sin(a);
      p?.moveTo(cx + c * inner, cy + s * inner);
      p?.lineTo(cx + c * (inner + len), cy + s * (inner + len));
    }
  }
  bloom ??= sprite(160, 160);
  const g2 = bloom.getContext('2d');
  const span = 640, k = bloom.width / span;
  if (g2) {
    g2.setTransform(1, 0, 0, 1, 0, 0);
    g2.clearRect(0, 0, bloom.width, bloom.height);
    g2.setTransform(k, 0, 0, k, -(cx - span / 2) * k, -(cy - span / 2) * k);
    g2.lineCap = 'round';
    g2.lineWidth = 16;
    g2.globalAlpha = 0.55;
    for (let gi = 0; gi < groups; gi++) {
      g2.strokeStyle = RAMP[Math.round(((gi + 0.5) / groups) * 95)] ?? CYAN;
      const path = ring[gi];
      if (path) g2.stroke(path);
    }
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(bloom, cx - span / 2, cy - span / 2, span, span);
  ctx.lineCap = 'round';
  ctx.lineWidth = 4.2;
  for (let gi = 0; gi < groups; gi++) {
    ctx.strokeStyle = RAMP[Math.round(((gi + 0.5) / groups) * 95)] ?? CYAN;
    const path = ring[gi];
    if (path) ctx.stroke(path);
  }
  ctx.restore();
  disc(ctx, cx, cy, r, frame.t, kick);
  const px = w * 0.64, top = 120, wx = px, wy = top + 190, ww = w - px - 60, wh = 70;
  const progress = radio.loop ? radio.song / radio.loop : 0;
  const env = radio.envelope ?? new Float32Array(96).fill(0.2);
  let peak = 1e-6;
  for (const v of env) peak = Math.max(peak, v);
  const played = new Path2D(), rest = new Path2D();
  env.forEach((v, i) => {
    const bx = wx + (i / env.length) * ww, bh = 4 + Math.sqrt(v / peak) * (wh - 4);
    (i / env.length < progress ? played : rest).roundRect(bx, wy + (wh - bh) / 2, ww / env.length - 2, bh, 1.5);
  });
  const wave = ctx.createLinearGradient(wx, 0, wx + ww, 0);
  wave.addColorStop(0, CYAN);
  wave.addColorStop(0.5, VIOLET);
  wave.addColorStop(1, PINK);
  ctx.fillStyle = wave;
  ctx.fill(played);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill(rest);
  const head = wx + progress * ww;
  ctx.fillStyle = alpha(PINK, 0.35);
  ctx.fillRect(head - 4, wy - 6, 8, wh + 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(head - 1, wy - 6, 2, wh + 12);
  text(ctx, mmss(radio.song), wx, wy + wh + 26, font(500, 12, MONO), SOFT);
  text(ctx, `${mmss(radio.loop)} · loops`, wx + ww, wy + wh + 26, font(500, 12, MONO), MUTED, 'right');
  if (!radio.playing) text(ctx, 'TAP ▶ TO LISTEN', wx + ww / 2, wy + wh + 26, font(600, 10, MONO), alpha(PINK, 0.6 + 0.4 * Math.sin(frame.t * 3)), 'center', 2);
  const button = radioButton(w, h);
  if (!playHalo) {
    playHalo = sprite(120, 120);
    const x = playHalo.getContext('2d');
    if (x) {
      const g = x.createRadialGradient(60, 60, 30, 60, 60, 60);
      g.addColorStop(0, alpha(PINK, 0.5));
      g.addColorStop(1, alpha(PINK, 0));
      x.fillStyle = g;
      x.fillRect(0, 0, 120, 120);
    }
  }
  const hs = 1 + kick * 0.12;
  ctx.drawImage(playHalo, button.x - 60 * hs, button.y - 60 * hs, 120 * hs, 120 * hs);
  ctx.beginPath();
  ctx.arc(button.x, button.y, 34 + kick * 2, 0, Math.PI * 2);
  const pg = ctx.createLinearGradient(button.x - 34, 0, button.x + 34, 0);
  pg.addColorStop(0, CYAN);
  pg.addColorStop(1, PINK);
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.fillStyle = '#0b0518';
  if (radio.playing) {
    ctx.fillRect(button.x - 9, button.y - 12, 6, 24);
    ctx.fillRect(button.x + 3, button.y - 12, 6, 24);
  } else {
    ctx.beginPath();
    ctx.moveTo(button.x - 8, button.y - 13);
    ctx.lineTo(button.x + 13, button.y);
    ctx.lineTo(button.x - 8, button.y + 13);
    ctx.closePath();
    ctx.fill();
  }
  const sy = h - 40, sh = 90, sx = 40, sw = w - 80, bw = sw / bins;
  const bars = Array.from({ length: 16 }, () => new Path2D()), mirror = Array.from({ length: 16 }, () => new Path2D());
  for (let i = 0; i < bins; i++) {
    const bh = 3 + (spectrum[i] ?? 0) * sh, gi = Math.floor((i / bins) * 16);
    bars[gi]?.roundRect(sx + i * bw, sy - bh, bw - 3, bh, 2);
    bars[gi]?.rect(sx + i * bw, sy - 3 - (radio.peaks[i] ?? 0) * sh - 5, bw - 3, 2);
    mirror[gi]?.roundRect(sx + i * bw, sy + 4, bw - 3, bh * 0.35, 2);
  }
  for (let gi = 0; gi < 16; gi++) {
    ctx.fillStyle = RAMP[Math.round(((gi + 0.5) / 16) * 95)] ?? CYAN;
    const bar = bars[gi], shadow = mirror[gi];
    if (bar) ctx.fill(bar);
    ctx.globalAlpha = 0.18;
    if (shadow) ctx.fill(shadow);
    ctx.globalAlpha = 1;
  }
}
