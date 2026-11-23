import { BODY, CYAN, INK, NUMBER, PINK, VIOLET, alpha, font, rr, text, width, type Context } from '../../canvas/paint.ts';

export const W = 1512;
export const H = 982;
export const MENU = 37;
export const CORNER = 30;
export const NOTCH_W = 130;
export const NOTCH_H = 32;
export const APPLE_LOGO = 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const mix = (a: string, b: string, t: number) => {
  const p = Number.parseInt(a.slice(1), 16), q = Number.parseInt(b.slice(1), 16);
  const c = (s: number) => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};
export const RAMP = Array.from({ length: 96 }, (_, i) => {
  const t = i / 95;
  return t < 0.5 ? mix(CYAN, VIOLET, t * 2) : mix(VIOLET, PINK, (t - 0.5) * 2);
});

export function safeProblems(box: Rect, margin = 6): string[] {
  const problems = new Set<string>();
  for (const [px, py] of [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]] as const) {
    if (px < margin || px > W - margin || py < 3 || py > H - margin) problems.add('outside screen');
    if (py < CORNER) {
      for (const cx of [CORNER, W - CORNER]) {
        const inCorner = cx === CORNER ? px < CORNER : px > W - CORNER;
        if (inCorner && Math.hypot(px - cx, py - CORNER) > CORNER - margin) problems.add('in rounded corner');
      }
    }
  }
  if (box.y < NOTCH_H + 3 && box.x + box.w > W / 2 - NOTCH_W / 2 - 8 && box.x < W / 2 + NOTCH_W / 2 + 8) problems.add('under notch');
  return [...problems];
}

let apple: Path2D | null = null;

export function menuBar(ctx: Context, appName: string, spectrum: Float32Array, visitors: number, clock: string): void {
  ctx.fillStyle = 'rgba(10,12,20,0.78)';
  ctx.fillRect(0, 0, W, MENU);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, MENU, W, 1);
  const mid = MENU / 2, base = mid + 4.6;
  apple ??= new Path2D(APPLE_LOGO);
  ctx.save();
  ctx.translate(21, mid - 8);
  ctx.scale(16 / 24, 16 / 24);
  ctx.fillStyle = INK;
  ctx.fill(apple);
  ctx.restore();
  text(ctx, appName, 51, base, font(700, 13, BODY), INK);
  let mx = 51 + width(ctx, appName, font(700, 13, BODY)) + 21;
  for (const item of ['File', 'Edit', 'View', 'Window', 'Help']) {
    text(ctx, item, mx, base, font(500, 13, BODY), 'rgba(238,242,251,0.88)');
    mx += width(ctx, item, font(500, 13, BODY)) + 20;
  }
  let rx = W - 22;
  text(ctx, clock, rx, base, font(500, 13, BODY), INK, 'right');
  rx -= width(ctx, clock, font(500, 13, BODY)) + 17;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.3;
  for (const [dy, knob] of [[-3.6, 0], [3.6, 1]] as const) {
    rr(ctx, rx - 17, mid + dy - 2.8, 16, 5.6, 2.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx - 17 + (knob ? 13.2 : 2.8), mid + dy, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  rx -= 18 + 17;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.7;
  for (const r of [9.5, 6.4, 3.3]) {
    ctx.beginPath();
    ctx.arc(rx - 9, mid + 5, r, -Math.PI * 0.77, -Math.PI * 0.23);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(rx - 9, mid + 5, 1.3, 0, Math.PI * 2);
  ctx.fill();
  rx -= 18 + 16;
  rr(ctx, rx - 25, mid - 6, 22.5, 12, 3.4);
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  rr(ctx, rx - 23, mid - 4, 15.5, 8, 1.8);
  ctx.fill();
  rr(ctx, rx - 1.8, mid - 2, 1.8, 4, 1);
  ctx.globalAlpha = 0.75;
  ctx.fill();
  ctx.globalAlpha = 1;
  rx -= 25 + 16;
  const people = NUMBER.format(visitors);
  text(ctx, people, rx, base, font(600, 12.5, BODY), INK, 'right');
  rx -= width(ctx, people, font(600, 12.5, BODY)) + 5;
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(rx - 6, mid - 3.6, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(rx - 6, mid + 6, 5.6, 4, 0, Math.PI, 0);
  ctx.fill();
  rx -= 12 + 15;
  const bins = 14, span = bins * 4.2;
  for (let i = 0; i < bins; i++) {
    const h = 2.5 + (spectrum[Math.floor((i / bins) * 70)] ?? 0) * 15;
    rr(ctx, rx - span + i * 4.2, mid + 7.5 - h, 2.6, h, 1.3);
    ctx.fillStyle = RAMP[Math.round((i / (bins - 1)) * 95)] ?? CYAN;
    ctx.fill();
  }
}

export function menuClock(now: Date, locale?: string): string {
  const day = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(now).replace(/,/g, '');
  return `${day}  ${new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(now)}`;
}

export const glow = (hex: string, a: number) => alpha(hex, a);
