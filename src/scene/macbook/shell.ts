import { BufferGeometry, EdgesGeometry, Frustum, Matrix4, Mesh, Vector3 } from 'three';
import type { Object3D, PerspectiveCamera } from 'three';

import type { Radio } from '../../audio/radio.ts';
import { BINS, BPM, KEY } from '../../audio/synth.ts';
import { BODY, CYAN, PINK, SOFT, VIOLET, alpha, font, loadFaces, rr, text } from '../../canvas/paint.ts';
import { liveScreen } from '../liveScreen.ts';
import { CONTENT, audienceFrame, audienceStatic, blenderFrame, blenderStatic, radioButton, radioFrame, radioStatic, type AppFrame, type BlenderData, type LiveFeed, type Wire } from './apps.ts';
import { H, MENU, W, menuBar, menuClock } from './display.ts';
import { APPS, MAIN, WINDOW, createSwitcher, hitApp, others, slotRect, type AppKey, type Slot } from './switcher.ts';

const SCREEN_MATERIAL = 'screen_code';
const BAR = 35;
const HOLD = 13;
const DURATION = 0.85;
const LIVE_EVERY_MS = 30_000;
const TITLES: Record<AppKey, [string, string]> = { blender: ['Blender', 'room.blend — Blender 5.2'], audience: ['Audience', 'Audience — baodhg.id.vn'], radio: ['Radio', 'Radio — baodhg FM'] };
const DIRTY: Record<AppKey, (w: number, h: number) => [number, number, number, number][]> = {
  radio: (w, h) => {
    const cx = w * 0.34, cy = h * 0.43, px = w * 0.64;
    return [[cx - 305, cy - 305, 610, 610], [px - 8, 290, w - 36 - px + 8, 260], [36, h - 150, w - 72, 150]];
  },
  blender: (w, h) => [[0, 52, w - 300, h - 52 - 22]],
  audience: (w, h) => [[24, 24, 862, 645], [CONTENT.w - 24 - 360 + 16, 40, 336, 400], [24, 24 + 645 + 18, w - 48, h - (24 + 645 + 18) - 24]],
};
const TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const OUTSIDE = (() => {
  const path = typeof Path2D === 'undefined' ? null : new Path2D();
  path?.rect(0, 0, W, H);
  path?.roundRect(MAIN.x, MAIN.y, MAIN.w, MAIN.h, 12);
  return path;
})();
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const easeOut = (p: number) => 1 - (1 - p) ** 4;
const lerp = (a: Slot, b: Slot, e: number): Slot => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e, skew: a.skew + (b.skew - a.skew) * e });

export interface MacbookOptions {
  camera: PerspectiveCamera;
  target: Vector3;
  radio: Radio;
  constrained: boolean;
  reducedMotion: boolean;
  start?: AppKey;
  stats: Omit<BlenderData, 'wire' | 'view'>;
  live: () => Promise<LiveFeed | null>;
}

export interface Macbook {
  update(nowMs: number): void;
  click(u: number, v: number, nowMs: number): void;
  meshes: Mesh[];
}

function canvas(w: number, h: number): HTMLCanvasElement {
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}

function chrome(ctx: CanvasRenderingContext2D, title: string): void {
  rr(ctx, 0, 0, WINDOW.w, WINDOW.h, 12);
  ctx.fillStyle = '#15171d';
  ctx.fill();
  ctx.save();
  rr(ctx, 0, 0, WINDOW.w, WINDOW.h, 12);
  ctx.clip();
  ctx.fillStyle = '#1e2027';
  ctx.fillRect(0, 0, WINDOW.w, BAR - 1);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, BAR - 1, WINDOW.w, 1);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((color, i) => {
    ctx.beginPath();
    ctx.arc(20 + i * 20, 17, 6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  });
  text(ctx, title, WINDOW.w / 2, 22, font(600, 13, BODY), SOFT, 'center');
  ctx.restore();
}

function border(ctx: CanvasRenderingContext2D): void {
  rr(ctx, 0.5, 0.5, WINDOW.w - 1, WINDOW.h - 1, 11.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function buildWire(room: Object3D, done: (wire: Wire) => void): void {
  const meshes: Mesh[] = [];
  room.traverse((node) => {
    if (node instanceof Mesh && node.geometry instanceof BufferGeometry && node.visible) meshes.push(node);
  });
  const chunks: Float32Array[] = [];
  const groups: number[] = [];
  let index = 0;
  const point = new Vector3();
  const step = () => {
    const started = performance.now();
    while (index < meshes.length && performance.now() - started < 8) {
      const mesh = meshes[index++];
      if (!mesh) continue;
      const name = mesh.name.toLowerCase();
      const group = /^(backdrop|walls|wall_lines)/.test(name) ? 0 : /^(neon|pc_case|curved|vertical|macbook|screen)/.test(name) ? 1 : 2;
      const edges = new EdgesGeometry(mesh.geometry, group === 0 ? 35 : 20);
      const source = edges.getAttribute('position');
      const out = new Float32Array(source.count * 3);
      for (let i = 0; i < source.count; i++) {
        point.fromBufferAttribute(source, i).applyMatrix4(mesh.matrixWorld);
        out[i * 3] = point.x;
        out[i * 3 + 1] = point.y;
        out[i * 3 + 2] = point.z;
      }
      edges.dispose();
      chunks.push(out);
      for (let i = 0; i < source.count / 2; i++) groups.push(group);
    }
    if (index < meshes.length) return void setTimeout(step, 0);
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const positions = new Float32Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      positions.set(chunk, offset);
      offset += chunk.length;
    }
    done({ positions, groups: Uint8Array.from(groups), count: total / 6 });
  };
  setTimeout(step, 0);
}

export function createMacbook(room: Object3D, options: MacbookOptions): Macbook | null {
  const scale = options.constrained ? 0.5 : 0.75;
  const screen = liveScreen(room, SCREEN_MATERIAL, Math.round(W * scale), Math.round(H * scale));
  if (!screen) return null;
  const out = screen.context;
  const bounds = screen.bounds;
  const present = screen.present;
  const frameEvery = options.constrained ? 1000 / 15 : 1000 / 30;
  const switcher = createSwitcher({ hold: HOLD, duration: DURATION, auto: !options.reducedMotion, start: options.start });
  const spectrum = new Float32Array(BINS);
  const peaks = new Float32Array(BINS);
  let wire: Wire | null = null;
  let feed: LiveFeed | null = null;
  let feedAt = -Infinity;
  let ready = false;
  let lastDraw = -Infinity;
  let lastSeconds = 0;
  let clock = '';
  let clockMinute = -1;
  let deskKey: AppKey | null = null;
  let deskAt = -Infinity;
  let transitionAt = -Infinity;
  const clockStart = performance.now();
  const blender: BlenderData = {
    ...options.stats,
    get wire() {
      return wire;
    },
    view: () => ({ eye: options.camera.position.toArray() as [number, number, number], target: options.target.toArray() as [number, number, number], fov: (options.camera.fov * Math.PI) / 180 }),
  };
  const desk = canvas(W, H);
  const deskCtx = desk.getContext('2d');
  const glow = canvas(Math.ceil(W / 8), Math.ceil(H / 8));
  const shadow = canvas(WINDOW.w + 200, WINDOW.h + 200);
  const layers = {} as Record<AppKey, { base: HTMLCanvasElement; live: HTMLCanvasElement; painted: number }>;
  const frustum = new Frustum();
  const projection = new Matrix4();

  function wallpaper(ctx: CanvasRenderingContext2D, t: number): void {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0a0716');
    g.addColorStop(1, '#03060c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const gctx = glow.getContext('2d');
    if (!gctx) return;
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.clearRect(0, 0, glow.width, glow.height);
    gctx.scale(1 / 8, 1 / 8);
    for (const [x0, y0, r, c, a, speed, phase] of [[260, 120, 620, PINK, 0.28, 0.07, 0], [1280, 860, 700, CYAN, 0.22, 0.05, 2], [900, 260, 520, VIOLET, 0.2, 0.06, 4]] as const) {
      const x = x0 + Math.sin(t * speed + phase) * 90, y = y0 + Math.cos(t * speed * 0.8 + phase) * 60;
      const radial = gctx.createRadialGradient(x, y, 0, x, y, r);
      radial.addColorStop(0, alpha(c, a));
      radial.addColorStop(1, alpha(c, 0));
      gctx.fillStyle = radial;
      gctx.fillRect(0, 0, W, H);
    }
    ctx.drawImage(glow, 0, 0, W, H);
  }

  function frameFor(key: AppKey, t: number, detail: number): AppFrame {
    return { t, since: switcher.since(key), detail, clock: TIME.format(new Date()) };
  }

  function drawApp(ctx: CanvasRenderingContext2D, key: AppKey, t: number, detail: number): void {
    const frame = frameFor(key, t, detail);
    if (key === 'blender') blenderFrame(ctx, CONTENT.w, CONTENT.h, blender, frame);
    else if (key === 'audience') audienceFrame(ctx, CONTENT.w, CONTENT.h, feed, frame);
    else {
      const song = options.radio.song;
      radioFrame(ctx, CONTENT.w, CONTENT.h, { spectrum, peaks, envelope: song?.envelope ?? null, song: options.radio.songTime(t), loop: song?.loop ?? 20, playing: options.radio.playing, seed: song?.seed ?? '' }, frame);
    }
  }

  function paintInto(ctx: CanvasRenderingContext2D, key: AppKey, t: number, detail: number): void {
    ctx.drawImage(layers[key].base, 0, 0);
    ctx.save();
    rr(ctx, 0, BAR, WINDOW.w, WINDOW.h - BAR, [0, 0, 12, 12]);
    ctx.clip();
    ctx.translate(0, BAR);
    drawApp(ctx, key, t, detail);
    ctx.restore();
    border(ctx);
  }

  function paint(key: AppKey, t: number): void {
    const ctx = layers[key].live.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, WINDOW.w, WINDOW.h);
    paintInto(ctx, key, t, key === switcher.active ? 1 : 3);
    layers[key].painted = t;
  }

  function drawWindow(ctx: CanvasRenderingContext2D, key: AppKey, rect: Slot): void {
    const s = rect.w / WINDOW.w;
    ctx.save();
    ctx.translate(rect.x, rect.y);
    ctx.transform(1, rect.skew, 0, 1, 0, 0);
    ctx.drawImage(shadow, -100 * s, -100 * s, shadow.width * s, shadow.height * s);
    ctx.drawImage(layers[key].live, 0, 0, rect.w, rect.h);
    ctx.restore();
  }

  function paintDesk(t: number, strip: AppKey[]): void {
    if (!deskCtx) return;
    wallpaper(deskCtx, t);
    strip.forEach((key, i) => {
      const rect = slotRect(i);
      drawWindow(deskCtx, key, rect);
      text(deskCtx, TITLES[key][0], rect.x + rect.w / 2, rect.y + rect.h + 24, font(500, 11, BODY), SOFT, 'center');
    });
    deskCtx.drawImage(shadow, MAIN.x - 100, MAIN.y - 100);
  }

  function compose(t: number): void {
    out.setTransform(scale, 0, 0, scale, 0, 0);
    const p = switcher.progress(t), previous = switcher.previous, active = switcher.active;
    const moving = p < 1 && previous !== null;
    const strip = others(active);
    if (moving && previous) {
      if (transitionAt !== switcher.switchedAt) {
        for (const key of APPS) if (key !== active) paint(key, t);
        if (deskCtx) wallpaper(deskCtx, t);
        deskKey = null;
        transitionAt = switcher.switchedAt;
      }
      paint(active, t);
      out.drawImage(desk, 0, 0);
      const before = others(previous), e = easeInOut(p);
      const rectOf = (key: AppKey, list: AppKey[]): Slot => (list.includes(key) ? slotRect(list.indexOf(key)) : MAIN);
      for (const key of [...strip.filter((k) => k !== previous), previous, active]) {
        const rect = lerp(rectOf(key, before), rectOf(key, strip), key === active ? easeOut(p) : e);
        drawWindow(out, key, rect);
        if (key !== active) {
          out.globalAlpha = key === previous ? e : 1;
          text(out, TITLES[key][0], rect.x + rect.w / 2, rect.y + rect.h + 24, font(500, 11, BODY), SOFT, 'center');
          out.globalAlpha = 1;
        }
      }
    } else {
      const full = deskKey !== active;
      let fresh = false;
      if (full || t - deskAt > 1 / 6) {
        for (const key of strip) paint(key, t);
        paintDesk(t, strip);
        deskAt = t;
        fresh = true;
      }
      if (full) {
        out.drawImage(desk, 0, 0);
        out.save();
        out.translate(MAIN.x, MAIN.y);
        paintInto(out, active, t, 1);
        out.restore();
        deskKey = active;
      } else {
        if (fresh) {
          out.save();
          if (OUTSIDE) out.clip(OUTSIDE, 'evenodd');
          out.drawImage(desk, 0, 0);
          out.restore();
        }
        out.save();
        out.translate(MAIN.x, MAIN.y);
        out.beginPath();
        for (const [x, y, w, h] of DIRTY[active](CONTENT.w, CONTENT.h)) out.rect(x, y + BAR, w, h);
        out.clip();
        out.drawImage(layers[active].base, 0, 0);
        out.translate(0, BAR);
        drawApp(out, active, t, 1);
        out.restore();
        out.drawImage(desk, 0, 0, W, MENU + 1, 0, 0, W, MENU + 1);
      }
    }
    const minute = Math.floor(Date.now() / 60000);
    if (minute !== clockMinute) {
      clockMinute = minute;
      clock = menuClock(new Date());
    }
    menuBar(out, TITLES[moving && p < 0.5 && previous ? previous : active][0], spectrum, feed?.visitors ?? 0, clock);
    present();
  }

  function visible(): boolean {
    projection.multiplyMatrices(options.camera.projectionMatrix, options.camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    return frustum.intersectsBox(bounds);
  }

  function refreshFeed(nowMs: number): void {
    if (nowMs - feedAt < LIVE_EVERY_MS) return;
    feedAt = nowMs;
    void options.live().then((next) => {
      if (next) feed = next;
    });
  }

  void loadFaces(`AaBb09 ·—→#…%:${menuClock(new Date())}`).then(() => {
    const sctx = shadow.getContext('2d');
    if (sctx) {
      sctx.shadowColor = 'rgba(0,0,0,0.62)';
      sctx.shadowBlur = 46;
      sctx.shadowOffsetY = 20;
      rr(sctx, 100, 100, WINDOW.w, WINDOW.h, 12);
      sctx.fillStyle = '#000';
      sctx.fill();
    }
    for (const key of APPS) {
      const base = canvas(WINDOW.w, WINDOW.h), live = canvas(WINDOW.w, WINDOW.h), ctx = base.getContext('2d');
      if (ctx) {
        chrome(ctx, TITLES[key][1]);
        ctx.save();
        rr(ctx, 0, 0, WINDOW.w, WINDOW.h, 12);
        ctx.clip();
        ctx.translate(0, BAR);
        if (key === 'blender') blenderStatic(ctx, CONTENT.w, CONTENT.h, blender);
        else if (key === 'audience') audienceStatic(ctx, CONTENT.w, CONTENT.h);
        else void options.radio.ready.then(() => {
          ctx.save();
          rr(ctx, 0, 0, WINDOW.w, WINDOW.h, 12);
          ctx.clip();
          ctx.translate(0, BAR);
          radioStatic(ctx, CONTENT.w, CONTENT.h, options.radio.song?.seed ?? '', BPM, KEY);
          ctx.restore();
          deskKey = null;
        });
        ctx.restore();
      }
      layers[key] = { base, live, painted: -1 };
    }
    ready = true;
  });
  buildWire(room, (built) => {
    wire = built;
  });

  return {
    meshes: screen.meshes,
    update(nowMs) {
      if (!ready) return;
      const t = (nowMs - clockStart) / 1000;
      switcher.tick(t);
      if (nowMs - lastDraw < frameEvery) return;
      if (!visible()) return;
      refreshFeed(nowMs);
      const dt = Math.min(0.1, Math.max(0, t - lastSeconds));
      lastSeconds = t;
      lastDraw = nowMs;
      options.radio.spectrum(t, spectrum);
      for (let b = 0; b < BINS; b++) peaks[b] = Math.max(spectrum[b] ?? 0, (peaks[b] ?? 0) - dt * 0.55);
      compose(t);
    },
    click(u, v, nowMs) {
      const t = (nowMs - clockStart) / 1000;
      const x = u * W, y = v * H;
      const picked = hitApp(others(switcher.active), x, y);
      if (picked) return void switcher.choose(picked, t);
      if (switcher.active === 'radio') {
        const button = radioButton(CONTENT.w, CONTENT.h);
        if (Math.hypot(x - (MAIN.x + button.x), y - (MAIN.y + BAR + button.y)) < button.r) {
          options.radio.toggle(t).catch((error: unknown) => console.warn(`Radio could not start: ${error instanceof Error ? error.message : String(error)}`));
          return;
        }
      }
      switcher.choose(APPS[(APPS.indexOf(switcher.active) + 1) % APPS.length] ?? 'blender', t);
    },
  };
}
