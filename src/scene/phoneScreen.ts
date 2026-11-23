import type { Object3D } from 'three';

import { BODY, CYAN, DISPLAY, INK, MONTHS, NUMBER, RAMP, font, githubMark, loadFaces, rr, text, width, type Context } from '../canvas/paint.ts';
import type { GithubNotification, GithubSummary } from '../github/summary.ts';
import { weekdayOf } from './github/charts.ts';
import { liveScreen } from './liveScreen.ts';

const SCREEN_MATERIAL = 'screen_phone';
const FULL_WIDTH = 1290;
const FULL_HEIGHT = 2796;
const SCALE = 0.5;
const CARDS = 3;
const VIETNAMESE = 'ăâêôơưđĂÂÊÔƠƯĐạảấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏốồổỗộớờởỡợụủứừửữựỳỷỹỵ';

export interface LocaleOptions {
  locale?: string | undefined;
  timeZone?: string | undefined;
}

export interface Card {
  title: string;
  body: string;
  at: string;
}

export function lockClock(date: Date, options: LocaleOptions = {}): string {
  return new Intl.DateTimeFormat(options.locale, { hour: 'numeric', minute: '2-digit', timeZone: options.timeZone })
    .formatToParts(date)
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim();
}

export function lockDate(date: Date, options: LocaleOptions = {}): string {
  const body = new Intl.DateTimeFormat(options.locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: options.timeZone }).format(date);
  return body.charAt(0).toLocaleUpperCase(options.locale) + body.slice(1);
}

export function relativeStamp(iso: string, now: Date, options: LocaleOptions = {}): string {
  const relative = new Intl.RelativeTimeFormat(options.locale, { numeric: 'auto', style: 'long' });
  const capital = (value: string) => value.charAt(0).toLocaleUpperCase(options.locale) + value.slice(1);
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return relative.format(0, 'second');
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 24) return relative.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 7) return capital(relative.format(-days, 'day'));
  return new Intl.DateTimeFormat(options.locale, { day: 'numeric', month: 'short', timeZone: options.timeZone }).format(new Date(iso));
}

export const minuteKey = (date: Date): number => Math.floor(date.getTime() / 60000);

export function notificationCards(notes: readonly GithubNotification[], about: { login: string; stars: number; contributions: number; createdAt: string; syncedAt: string }): Card[] {
  const cards = notes.slice(0, CARDS).map((note): Card => {
    if (note.kind === 'merged') return { title: note.repo, body: `Pull request #${note.number} merged · ${note.title}`, at: note.at };
    if (note.kind === 'star') return { title: `${about.login}/${note.repo}`, body: `Your repository got a new star · ${NUMBER.format(about.stars)} stars`, at: note.at };
    return { title: about.login, body: `New follower · ${NUMBER.format(note.total)} followers`, at: note.at };
  });
  if (cards.length < CARDS) {
    const joined = new Date(about.createdAt);
    cards.push({ title: about.login, body: `${NUMBER.format(about.contributions)} contributions since ${MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()}`, at: about.syncedAt });
  }
  return cards.sort((a, b) => b.at.localeCompare(a.at));
}

export function clipToWidth(value: string, room: number, measure: (value: string) => number): string {
  if (measure(value) <= room) return value;
  let cut = value;
  while (cut.length > 1 && measure(`${cut.trimEnd()}…`) > room) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function wrap(ctx: Context, body: string, max: number, style: string): string[] {
  ctx.font = style;
  const lines = [''];
  for (const word of body.split(' ')) {
    const last = lines[lines.length - 1] ?? '';
    const next = last ? `${last} ${word}` : word;
    if (ctx.measureText(next).width > max && last) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  if (lines.length > 2) lines[1] = clipToWidth(`${lines[1]} ${lines.slice(2).join(' ')}`, max, (value) => ctx.measureText(value).width);
  return lines.slice(0, 2);
}

export function drawLockScreen(ctx: Context, summary: GithubSummary, now: Date, options: LocaleOptions = {}): void {
  const W = FULL_WIDTH, H = FULL_HEIGHT;
  ctx.textBaseline = 'alphabetic';
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#120a26');
  sky.addColorStop(0.45, '#1d0f3d');
  sky.addColorStop(0.66, '#4a1766');
  sky.addColorStop(0.8, '#b02c7c');
  sky.addColorStop(0.9, '#f0564e');
  sky.addColorStop(1, '#ffa23a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const halo = ctx.createRadialGradient(W * 0.5, H * 0.95, 0, W * 0.5, H * 0.95, 1300);
  halo.addColorStop(0, 'rgba(255,170,90,0.35)');
  halo.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  const clock = lockClock(now, options);
  text(ctx, clock, 120, 112, font(600, 46, BODY), INK);
  for (let b = 0; b < 4; b++) {
    rr(ctx, 1000 + b * 16, 96 - b * 8, 11, 14 + b * 8, 3);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  text(ctx, '5G', 1078, 112, font(700, 38, BODY), INK);
  rr(ctx, 1146, 82, 76, 36, 11);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 3;
  ctx.stroke();
  rr(ctx, 1152, 88, 54, 24, 7);
  ctx.fillStyle = INK;
  ctx.fill();
  rr(ctx, W / 2 - 190, 36, 380, 112, 56);
  ctx.fillStyle = '#000';
  ctx.fill();
  text(ctx, lockDate(now, options), W / 2, 300, font(600, 58, BODY), 'rgba(255,255,255,0.86)', 'center');
  text(ctx, clock, W / 2, 620, font(700, 330, BODY), 'rgba(255,255,255,0.94)', 'center', -8);

  const wy = 720, wh = 300;
  const glass = (x: number, y: number, w: number, h: number, r: number) => {
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  glass(90, wy, 640, wh, 56);
  githubMark(ctx, 156, wy + 62, 34, 'rgba(255,255,255,0.86)');
  text(ctx, 'CONTRIBUTIONS', 190, wy + 73, font(600, 30, BODY), 'rgba(255,255,255,0.7)', 'left', 2);
  text(ctx, NUMBER.format(summary.totals.contributions), 140, wy + 150, font(700, 72, DISPLAY), INK);
  summary.weeks.slice(-17).forEach((week, wi) =>
    week.forEach((day) => {
      rr(ctx, 140 + wi * 32, wy + 178 + weekdayOf(day.date) * 14 - 4, 26, 10, 3);
      ctx.fillStyle = day.count === 0 ? 'rgba(255,255,255,0.14)' : RAMP[day.level];
      ctx.fill();
    }),
  );
  const share = summary.totals.activeDays / Math.max(1, summary.totals.days);
  const cx = 770 + 215, cy = wy + 122;
  glass(cx - 215, wy, 430, wh, 56);
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(cx, cy, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = CYAN;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
  ctx.stroke();
  text(ctx, `${Math.round(share * 100)}%`, cx, cy + 16, font(700, 46, DISPLAY), INK, 'center');
  text(ctx, 'DAYS ACTIVE', cx, wy + wh - 30, font(600, 24, BODY), 'rgba(255,255,255,0.7)', 'center', 2);

  const cards = notificationCards(summary.notifications, { login: summary.login, stars: summary.totals.stars, contributions: summary.totals.contributions, createdAt: summary.createdAt, syncedAt: summary.syncedAt });
  let ny = 1500;
  for (const card of cards) {
    const bodyStyle = font(400, 42, BODY);
    const lines = wrap(ctx, card.body, W - 120 - 270 - 60, bodyStyle);
    const nh = 150 + lines.length * 54;
    rr(ctx, 60, ny, W - 120, nh, 54);
    ctx.fillStyle = 'rgba(38,24,70,0.66)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const ix = 100, iy = ny + nh / 2 - 60;
    rr(ctx, ix, iy, 120, 120, 27);
    const tileFill = ctx.createLinearGradient(0, iy, 0, iy + 120);
    tileFill.addColorStop(0, '#24292f');
    tileFill.addColorStop(1, '#0d1117');
    ctx.fillStyle = tileFill;
    ctx.fill();
    githubMark(ctx, ix + 60, iy + 60, 74, '#ffffff');
    const tx = 260;
    const stamp = relativeStamp(card.at, now, options);
    const room = W - 104 - width(ctx, stamp, font(400, 38, BODY)) - 36 - tx;
    ctx.font = font(600, 44, BODY);
    const title = clipToWidth(card.title, room, (value) => ctx.measureText(value).width);
    text(ctx, title, tx, ny + 88, font(600, 44, BODY), INK);
    text(ctx, stamp, W - 104, ny + 88, font(400, 38, BODY), 'rgba(255,255,255,0.55)', 'right');
    lines.forEach((line, li) => text(ctx, line, tx, ny + 146 + li * 54, bodyStyle, 'rgba(255,255,255,0.84)'));
    ny += nh + 22;
  }
  const button = (bx: number, draw: () => void) => {
    ctx.beginPath();
    ctx.arc(bx, 2560, 78, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,10,30,0.34)';
    ctx.fill();
    ctx.save();
    ctx.translate(bx, 2560);
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.strokeStyle = 'rgba(255,255,255,0.94)';
    draw();
    ctx.restore();
  };
  button(210, () => {
    ctx.beginPath();
    ctx.moveTo(-20, -34);
    ctx.lineTo(20, -34);
    ctx.lineTo(20, -16);
    ctx.lineTo(11, -4);
    ctx.lineTo(11, 36);
    ctx.lineTo(-11, 36);
    ctx.lineTo(-11, -4);
    ctx.lineTo(-20, -16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(20,10,30,0.9)';
    rr(ctx, -4, 4, 8, 14, 4);
    ctx.fill();
  });
  button(W - 210, () => {
    rr(ctx, -36, -22, 72, 50, 10);
    ctx.fill();
    rr(ctx, -14, -32, 28, 14, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,10,30,0.92)';
    ctx.beginPath();
    ctx.arc(0, 3, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.beginPath();
    ctx.arc(0, 3, 9, 0, Math.PI * 2);
    ctx.fill();
  });
  rr(ctx, W / 2 - 210, 2742, 420, 15, 7.5);
  ctx.fillStyle = INK;
  ctx.fill();
}

export interface PhoneScreen {
  show(summary: GithubSummary): void;
  update(now: Date): void;
}

export function createPhoneScreen(room: Object3D): PhoneScreen | null {
  const screen = liveScreen(room, SCREEN_MATERIAL, Math.round(FULL_WIDTH * SCALE), Math.round(FULL_HEIGHT * SCALE));
  if (!screen) return null;
  let summary: GithubSummary | null = null;
  let ready = false;
  let drawn = -1;
  const draw = (now: Date) => {
    if (!summary || !ready) return;
    drawn = minuteKey(now);
    screen.context.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    drawLockScreen(screen.context, summary, now);
    screen.present();
  };
  return {
    show(next) {
      summary = next;
      const now = new Date();
      const sample = [lockClock(now), lockDate(now), relativeStamp(new Date(now.getTime() - 2 * 864e5).toISOString(), now), relativeStamp(new Date(now.getTime() - 36e5).toISOString(), now)].join(' ');
      void loadFaces(`AaBb09 ’…·#%${VIETNAMESE}${sample}${next.login}`).then((complete) => {
        if (!complete) {
          console.warn('Lock screen keeps the baked image: fonts are missing glyphs for this language');
          return;
        }
        ready = true;
        draw(new Date());
      });
    },
    update(now) {
      if (ready && minuteKey(now) !== drawn) draw(now);
    },
  };
}
