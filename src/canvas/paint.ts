export const INK = '#eef2fb';
export const SOFT = '#a9b3c6';
export const MUTED = '#6f7a8e';
export const FAINT = 'rgba(255,255,255,0.07)';
export const CYAN = '#35d6ff';
export const PINK = '#ff3d8b';
export const VIOLET = '#8b7bff';
export const AMBER = '#ffb547';
export const GREEN = '#3ddc97';
export const RAMP = ['#1a2130', '#0e4b63', '#1592c2', '#6c7bff', '#ff3d8b'] as const;
export const DISPLAY = 'Unbounded';
export const BODY = 'Inter';
export const MONO = '"JetBrains Mono"';
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const NUMBER = new Intl.NumberFormat('en-US');

export const GITHUB_MARK_PATH =
  'M12.5.75C6.146.75 1 5.896 1 12.25c0 5.089 3.292 9.387 7.863 10.91.575.101.79-.244.79-.546 0-.273-.014-1.178-.014-2.142-2.889.532-3.636-.704-3.866-1.35-.13-.331-.69-1.352-1.18-1.625-.402-.216-.977-.748-.014-.762.906-.014 1.553.834 1.769 1.179 1.035 1.74 2.688 1.25 3.349.948.1-.747.402-1.25.733-1.538-2.559-.287-5.232-1.279-5.232-5.678 0-1.25.445-2.285 1.178-3.09-.115-.288-.517-1.467.115-3.048 0 0 .963-.302 3.163 1.179.92-.259 1.897-.388 2.875-.388.977 0 1.955.13 2.875.388 2.2-1.495 3.162-1.179 3.162-1.179.633 1.581.23 2.76.115 3.048.733.805 1.179 1.825 1.179 3.09 0 4.413-2.688 5.39-5.247 5.678.417.36.776 1.05.776 2.128 0 1.538-.014 2.774-.014 3.162 0 .302.216.662.79.547C20.709 21.637 24 17.324 24 12.25 24 5.896 18.854.75 12.5.75Z';

export type Context = CanvasRenderingContext2D;
export type Align = CanvasTextAlign;

export const font = (weight: number, size: number, family: string): string => `${weight} ${size}px ${family}`;

export function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function compact(value: number): string {
  const abs = Math.abs(value);
  if (abs < 1000) return String(abs);
  if (abs >= 1e6) return `${Number((abs / 1e6).toFixed(abs >= 1e7 ? 1 : 2))}M`;
  const k = abs / 1000;
  return `${k >= 100 || Number.isInteger(k) ? Math.round(k) : k.toFixed(1)}k`;
}

export function shortDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function monthName(iso: string): string {
  const month = Number(iso.slice(5, 7)) - 1;
  return month === 0 ? `Jan ’${iso.slice(2, 4)}` : (MONTHS[month] ?? '');
}

export function joinedLabel(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]?.toUpperCase()} ’${iso.slice(2, 4)}`;
}

export function rr(ctx: Context, x: number, y: number, w: number, h: number, r: number | number[]): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function text(ctx: Context, body: string, x: number, y: number, style: string, color: string | CanvasGradient, align: Align = 'left', spacing = 0): void {
  ctx.font = style;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(body, x, y);
  ctx.letterSpacing = '0px';
}

export function width(ctx: Context, body: string, style: string, spacing = 0): number {
  ctx.font = style;
  ctx.letterSpacing = `${spacing}px`;
  const measured = ctx.measureText(body).width;
  ctx.letterSpacing = '0px';
  return measured;
}

let mark: Path2D | null = null;

export function githubMark(ctx: Context, cx: number, cy: number, size: number, color: string): void {
  mark ??= new Path2D(GITHUB_MARK_PATH);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 23.25, size / 23.25);
  ctx.translate(-12.5, -12.25);
  ctx.fillStyle = color;
  ctx.fill(mark);
  ctx.restore();
}

export function hexagon(ctx: Context, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    const px = cx + r * Math.cos(a);
    const py = cy + r * Math.sin(a);
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

export const FACES: [number, string][] = [[700, DISPLAY], [400, BODY], [500, BODY], [600, BODY], [700, BODY], [400, MONO], [500, MONO], [700, MONO]];

export async function loadFaces(glyphs: string, faces: [number, string][] = FACES): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts) return false;
  try {
    await Promise.all(faces.map(([weight, family]) => document.fonts.load(font(weight, 30, family), glyphs)));
  } catch (error) {
    console.warn(`Fonts failed to load: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
  const missing = faces.filter(([weight, family]) => !document.fonts.check(font(weight, 30, family), glyphs));
  if (missing.length) console.warn(`Fonts missing glyphs, screens fall back to system fonts: ${missing.map(([weight, family]) => `${weight} ${family}`).join(', ')}`);
  return missing.length === 0;
}
