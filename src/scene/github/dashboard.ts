import { AMBER, BODY, CYAN, DISPLAY, FAINT, GREEN, INK, MONO, MONTHS, MUTED, NUMBER, PINK, RAMP, SOFT, VIOLET, alpha, compact, font, githubMark, hexagon, joinedLabel, monthName, rr, shade, shortDate, text, width, type Context } from '../../canvas/paint.ts';
import type { GithubSummary } from '../../github/summary.ts';
import { ago, bento, cubeCells, donutArcs, freshness, hourSegment, locTicks, nightShare, weekdayOf, type Box } from './charts.ts';

export const DASHBOARD_WIDTH = 1720;
export const DASHBOARD_HEIGHT = 818;
const MARGIN = 28;
const GAP = 16;
const WEEKDAY_NAMES = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

function tile(ctx: Context, box: Box, title: string, accent: string): void {
  const { x, y, w, h } = box;
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, 'rgba(255,255,255,0.058)');
  fill.addColorStop(1, 'rgba(255,255,255,0.024)');
  rr(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.085)';
  rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 17.5);
  ctx.stroke();
  const shine = ctx.createLinearGradient(x, 0, x + w, 0);
  shine.addColorStop(0, 'rgba(255,255,255,0)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0.16)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(x + 24, y, w - 48, 1);
  ctx.fillStyle = accent;
  rr(ctx, x + 20, y + 21, 6, 6, 3);
  ctx.fill();
  text(ctx, title.toUpperCase(), x + 34, y + 28, font(500, 11, MONO), MUTED, 'left', 1.6);
}

function pending(ctx: Context, box: Box, line: string): void {
  text(ctx, line, box.x + box.w / 2, box.y + box.h / 2 + 10, font(500, 12, MONO), MUTED, 'center', 1.2);
}

function axisBreak(ctx: Context, x0: number, x1: number, lineY: number, above: string[], below: string): void {
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(x0, lineY);
  ctx.lineTo(x1, lineY);
  ctx.stroke();
  ctx.setLineDash([]);
  const mid = (x0 + x1) / 2;
  ctx.strokeStyle = alpha(CYAN, 0.75);
  ctx.lineWidth = 1.5;
  for (const dx of [-3, 3]) {
    ctx.beginPath();
    ctx.moveTo(mid + dx - 3, lineY + 6);
    ctx.lineTo(mid + dx + 3, lineY - 6);
    ctx.stroke();
  }
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(x0, lineY, 2.5, 0, Math.PI * 2);
  ctx.fill();
  [...above].reverse().forEach((line, i) => text(ctx, line, x0, lineY - 10 - i * 13, font(500, 9, MONO), i === 0 ? INK : MUTED, 'left', 1));
  if (below) text(ctx, below, x0, lineY + 16, font(500, 9, MONO), MUTED, 'left', 0.6);
}

function header(ctx: Context, s: GithubSummary, now: Date): void {
  githubMark(ctx, MARGIN + 13, MARGIN + 17, 26, INK);
  text(ctx, s.login, MARGIN + 38, MARGIN + 24, font(700, 21, DISPLAY), INK);
  const loginWidth = width(ctx, s.login, font(700, 21, DISPLAY));
  text(ctx, 'GitHub telemetry', MARGIN + 38 + loginWidth + 14, MARGIN + 23, font(500, 15, BODY), MUTED);
  const stale = freshness(s, now) === 'stale';
  const tone = stale ? AMBER : GREEN;
  const live = `${stale ? 'STALE' : 'LIVE'} · SYNCED ${ago(s.sources.aggregateSyncedAt && stale ? s.sources.aggregateSyncedAt : s.syncedAt, now).toUpperCase()}`;
  const liveWidth = width(ctx, live, font(500, 11, MONO), 1.4) + 40;
  const left = DASHBOARD_WIDTH - MARGIN - liveWidth;
  rr(ctx, left, MARGIN + 4, liveWidth, 28, 14);
  ctx.fillStyle = alpha(tone, 0.09);
  ctx.fill();
  ctx.strokeStyle = alpha(tone, 0.28);
  ctx.stroke();
  ctx.fillStyle = tone;
  ctx.shadowColor = tone;
  ctx.shadowBlur = 10;
  rr(ctx, left + 14, MARGIN + 14, 8, 8, 4);
  ctx.fill();
  ctx.shadowBlur = 0;
  text(ctx, live, left + 30, MARGIN + 22, font(500, 11, MONO), stale ? '#ffd9a0' : '#9ff0c8', 'left', 1.4);
}

function rankTile(ctx: Context, box: Box, s: GithubSummary, now: Date): void {
  tile(ctx, box, 'Rank', PINK);
  const { x, y, w, h } = box;
  const cx = x + 20 + 64, cy = y + h / 2 + 14, r = 58;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.strokeStyle = FAINT;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  const share = 1 - s.rank.percentile / 100;
  const conic = ctx.createConicGradient(-Math.PI / 2, cx, cy);
  conic.addColorStop(0, CYAN);
  conic.addColorStop(share, PINK);
  conic.addColorStop(1, PINK);
  ctx.strokeStyle = conic;
  ctx.shadowColor = alpha(PINK, 0.6);
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  text(ctx, s.rank.level, cx, cy + 10, font(700, 32, DISPLAY), INK, 'center');
  text(ctx, `TOP ${Math.round(s.rank.percentile)}%`, cx, cy + 32, font(500, 10, MONO), MUTED, 'center', 1.2);
  const left = x + 168, right = x + w - 20;
  text(ctx, s.login, left, y + 66, font(700, 25, BODY), INK);
  const joined = new Date(s.createdAt);
  const years = Math.floor((now.getTime() - joined.getTime()) / (365.25 * 864e5));
  text(ctx, `since ${MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()} · ${years} years`, left, y + 88, font(500, 12, MONO), MUTED);
  const rows: [string, string][] = [['Commits', s.totals.commits === null ? '—' : NUMBER.format(s.totals.commits)], ['Pull requests', NUMBER.format(s.totals.pullRequests)], ['Issues', NUMBER.format(s.totals.issues)]];
  rows.forEach(([key, value], i) => {
    const ry = y + 128 + i * 30;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(left, ry - 20, right - left, 1);
    text(ctx, key, left, ry, font(500, 13, BODY), SOFT);
    text(ctx, value, right, ry, font(600, 14, BODY), INK, 'right');
  });
}

function heroTile(ctx: Context, box: Box, s: GithubSummary): void {
  const joined = s.createdAt.slice(0, 10);
  tile(ctx, box, `Contributions · all time · since ${MONTHS[Number(joined.slice(5, 7)) - 1]} ${joined.slice(0, 4)}`, CYAN);
  const { x, y, w, h } = box;
  text(ctx, NUMBER.format(s.totals.contributions), x + 20, y + 92, font(700, 54, DISPLAY), INK);
  const facts: [string, string][] = [
    [`${s.totals.activeDays}`, 'active days'],
    [`${s.busiest?.count ?? 0}`, s.busiest ? `peak · ${shortDate(s.busiest.date)}` : 'peak'],
    [`${Math.round(s.totals.contributions / Math.max(1, s.totals.days))}`, 'per day'],
  ];
  let fx = x + w - 20;
  for (const [value, label] of [...facts].reverse()) {
    const cw = Math.max(width(ctx, value, font(600, 22, BODY)), width(ctx, label.toUpperCase(), font(500, 10, MONO), 1.2));
    text(ctx, value, fx, y + 68, font(600, 22, BODY), INK, 'right');
    text(ctx, label.toUpperCase(), fx, y + 88, font(500, 10, MONO), MUTED, 'right', 1.2);
    fx -= cw + 32;
  }
  const weeks = s.weeks;
  const days = weeks.flat();
  if (days.length === 0) return;
  const max = Math.max(1, ...days.map((d) => d.count));
  const legendY = y + h - 22;
  const maxBar = 150;
  const depth = { x: 5.4, y: -5.6 };
  const lead = 84;
  const step = (w - 40 - lead - 6 * depth.x - 4) / weeks.length;
  const ox = x + 20 + lead;
  const oy = legendY - 34;
  const cellW = step * 0.78, cellD = 0.78;
  const today = days[days.length - 1]?.date;
  const point = (wi: number, row: number) => ({ x: ox + wi * step + row * depth.x, y: oy + row * depth.y });
  const cells = cubeCells(weeks);
  const face = (pts: { x: number; y: number }[], color: string) => {
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (const c of cells) {
    const p = point(c.week, c.row);
    const bar = c.count === 0 ? 2 : 5 + (maxBar - 5) * Math.sqrt(c.count / max);
    const isToday = c.date === today;
    const base = isToday ? PINK : RAMP[c.level];
    const a0 = { x: p.x, y: p.y };
    const b0 = { x: p.x + cellW, y: p.y };
    const c0 = { x: b0.x + depth.x * cellD, y: b0.y + depth.y * cellD };
    const d0 = { x: p.x + depth.x * cellD, y: p.y + depth.y * cellD };
    const up = (q: { x: number; y: number }) => ({ x: q.x, y: q.y - bar });
    face([a0, d0, up(d0), up(a0)], shade(base, -0.42));
    face([a0, b0, up(b0), up(a0)], c.level === 0 && !isToday ? '#151a25' : shade(base, -0.2));
    if (c.level >= 3 || isToday) {
      ctx.shadowColor = alpha(base, 0.8);
      ctx.shadowBlur = 14;
    }
    face([up(a0), up(b0), up(c0), up(d0)], c.level === 0 && !isToday ? '#232b3b' : shade(base, 0.18));
    ctx.shadowBlur = 0;
  }
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const firstDay = week[0];
    if (!firstDay) return;
    const first = new Date(`${firstDay.date}T00:00:00Z`);
    if (first.getUTCMonth() !== lastMonth && first.getUTCDate() <= 7) {
      lastMonth = first.getUTCMonth();
      if (lastMonth % 2 === 0 || wi === 0) text(ctx, monthName(firstDay.date), ox + wi * step, oy + 16, font(500, 10, MONO), MUTED, 'left', 0.8);
    }
  });
  if (s.dormant) axisBreak(ctx, x + 20, ox - 14, oy, [`${Math.round(s.dormant.weeks / 52)} YRS · ${s.dormant.contributions}`, 'JOINED'], joinedLabel(s.createdAt));
  const last = days[days.length - 1];
  if (last) {
    const tp = point(weeks.length - 1, weekdayOf(last.date));
    text(ctx, 'TODAY', tp.x + cellW / 2 + 2, tp.y - 14, font(500, 9, MONO), PINK, 'right', 1.2);
  }
  const peakCell = s.busiest ? cells.find((c) => c.date === s.busiest?.date) : undefined;
  if (peakCell && s.busiest) {
    const pp = point(peakCell.week, peakCell.row);
    const peakTop = pp.y - maxBar - 10;
    ctx.strokeStyle = alpha(PINK, 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pp.x + cellW / 2, peakTop);
    ctx.lineTo(pp.x + cellW / 2, peakTop - 16);
    ctx.stroke();
    text(ctx, `${s.busiest.count} · ${shortDate(s.busiest.date).toUpperCase()}`, pp.x + cellW / 2, peakTop - 22, font(500, 10, MONO), PINK, 'center', 1.2);
  }
  text(ctx, 'LESS', x + 20, legendY, font(500, 10, MONO), MUTED, 'left', 1.2);
  RAMP.forEach((color, i) => {
    rr(ctx, x + 58 + i * 16, legendY - 10, 11, 11, 3);
    ctx.fillStyle = i === 0 ? '#232b3b' : color;
    ctx.fill();
  });
  text(ctx, 'MORE', x + 146, legendY, font(500, 10, MONO), MUTED, 'left', 1.2);
  const names = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const peak = Math.max(1, ...s.weekdays);
  const bw = 20, gap = 7, wx = x + 20, wy = y + 128, wh = 30;
  text(ctx, 'BY WEEKDAY', wx, wy, font(500, 10, MONO), MUTED, 'left', 1.2);
  text(ctx, `${WEEKDAY_NAMES[s.weekdays.indexOf(peak)] ?? ''} lead`, wx + 7 * (bw + gap) + 8, wy + 14 + wh - 4, font(500, 12, BODY), SOFT);
  s.weekdays.forEach((value, i) => {
    const bh = 4 + (wh - 4) * (value / peak);
    rr(ctx, wx + i * (bw + gap), wy + 14 + wh - bh, bw, bh, 3);
    ctx.fillStyle = value === peak ? PINK : alpha(CYAN, 0.3 + 0.55 * (value / peak));
    ctx.fill();
    text(ctx, names[i] ?? '', wx + i * (bw + gap) + bw / 2, wy + 14 + wh + 14, font(500, 9, MONO), value === peak ? PINK : MUTED, 'center');
  });
}

function streakTile(ctx: Context, box: Box, s: GithubSummary, now: Date): void {
  tile(ctx, box, 'Streak', AMBER);
  const { x, y, w, h } = box;
  const longest = s.streak.longest;
  text(ctx, `${longest.length}`, x + 20, y + 100, font(700, 56, DISPLAY), INK);
  const nw = width(ctx, `${longest.length}`, font(700, 56, DISPLAY));
  text(ctx, 'days', x + 28 + nw, y + 80, font(600, 15, BODY), SOFT);
  text(ctx, 'longest', x + 28 + nw, y + 99, font(500, 13, BODY), MUTED);
  if (longest.from && longest.to) text(ctx, `${shortDate(longest.from)} → ${shortDate(longest.to)}`, x + 20, y + 124, font(500, 12, MONO), AMBER);
  const right = x + w - 20;
  const rate = s.totals.activeDays / Math.max(1, s.totals.days);
  const rows: [string, string][] = s.streak.current > 0 || !s.streak.lastActive
    ? [[`${s.streak.current} days`, 'current'], [`${Math.round(rate * 100)}%`, 'days active']]
    : [[ago(`${s.streak.lastActive}T12:00:00Z`, now), 'last active'], [`${Math.round(rate * 100)}%`, 'days active']];
  rows.forEach(([value, label], i) => {
    text(ctx, value, right, y + 72 + i * 42, font(600, 18, BODY), INK, 'right');
    text(ctx, label.toUpperCase(), right, y + 88 + i * 42, font(500, 10, MONO), MUTED, 'right', 1.2);
  });
  const days = s.weeks.flat();
  if (days.length === 0) return;
  const sx = x + 20 + 34, sw = w - 40 - 34, sy = y + h - 58, sh = 26;
  axisBreak(ctx, x + 20, sx - 6, sy + sh - 2, [], joinedLabel(s.createdAt));
  const step = sw / days.length;
  days.forEach((day, i) => {
    const inLongest = !!longest.from && !!longest.to && day.date >= longest.from && day.date <= longest.to;
    const bar = day.count === 0 ? 4 : 8 + (sh - 8) * Math.min(1, Math.sqrt(day.count / 200));
    ctx.fillStyle = day.count === 0 ? 'rgba(255,255,255,0.07)' : inLongest ? alpha(AMBER, 0.55 + 0.45 * (day.level / 4)) : alpha(CYAN, 0.25 + 0.5 * (day.level / 4));
    ctx.fillRect(sx + i * step, sy + sh - bar, Math.max(step - 0.4, 0.6), bar);
  });
  const from = days.findIndex((d) => d.date === longest.from);
  const to = days.findIndex((d) => d.date === longest.to);
  if (from >= 0 && to >= 0) {
    ctx.strokeStyle = alpha(AMBER, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx + from * step, sy - 6);
    ctx.lineTo(sx + from * step, sy - 10);
    ctx.lineTo(sx + (to + 1) * step, sy - 10);
    ctx.lineTo(sx + (to + 1) * step, sy - 6);
    ctx.stroke();
  }
  const months: [number, string][] = [];
  days.forEach((d, i) => {
    if (d.date.endsWith('-01')) months.push([i, monthName(d.date)]);
  });
  months.filter((_, i) => i % 3 === 1).forEach(([i, name]) => text(ctx, name, sx + i * step, sy + sh + 16, font(500, 9, MONO), MUTED, 'left', 0.6));
}

function trophyTile(ctx: Context, box: Box, s: GithubSummary): void {
  tile(ctx, box, 'Trophies', VIOLET);
  const { x, y, w, h } = box;
  const cols = 2, cw = (w - 40) / cols, ch = (h - 60) / 3;
  s.trophies.forEach((trophy, i) => {
    const cx = x + 20 + (i % cols) * cw, cy = y + 46 + Math.floor(i / cols) * ch;
    const tone = trophy.step >= 6 ? PINK : trophy.step >= 3 ? CYAN : trophy.step >= 2 ? VIOLET : MUTED;
    const hx = cx + 20, hy = cy + ch / 2;
    hexagon(ctx, hx, hy, 19);
    const fill = ctx.createLinearGradient(hx, hy - 19, hx, hy + 19);
    fill.addColorStop(0, alpha(tone, 0.34));
    fill.addColorStop(1, alpha(tone, 0.06));
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = alpha(tone, 0.9);
    if (trophy.step >= 6) {
      ctx.shadowColor = alpha(tone, 0.8);
      ctx.shadowBlur = 12;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    text(ctx, trophy.tier, hx, hy + 4, font(700, trophy.tier.length > 2 ? 9.5 : 12, DISPLAY), INK, 'center');
    const valueText = trophy.value === null ? '—' : compact(trophy.value);
    const valueWidth = width(ctx, valueText, font(500, 11, MONO));
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx + 50, hy - 18, cw - 66 - valueWidth - 8, 22);
    ctx.clip();
    text(ctx, trophy.name, cx + 50, hy - 3, font(600, 13, BODY), INK);
    ctx.restore();
    text(ctx, valueText, cx + cw - 16, hy - 3, font(500, 11, MONO), SOFT, 'right');
    const pip = (cw - 66) / trophy.of;
    for (let k = 0; k < trophy.of; k++) {
      ctx.fillStyle = k < trophy.step ? tone : 'rgba(255,255,255,0.1)';
      rr(ctx, cx + 50 + k * pip, hy + 8, pip - 3, 4, 2);
      ctx.fill();
    }
  });
}

function languageTile(ctx: Context, box: Box, s: GithubSummary): void {
  tile(ctx, box, 'Languages', GREEN);
  const languages = s.languages;
  if (!languages || languages.length === 0) return pending(ctx, box, 'SYNCING FROM GITHUB ACTIONS');
  const { x, y, w, h } = box;
  const cx = x + 20 + 66, cy = y + h / 2 + 12, r = 56;
  ctx.lineWidth = 15;
  ctx.lineCap = 'butt';
  for (const arc of donutArcs(languages, 0.045)) {
    ctx.strokeStyle = arc.color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, arc.start, arc.end);
    ctx.stroke();
  }
  const lead = languages[0];
  if (lead) {
    text(ctx, `${Math.round(lead.share * 100)}%`, cx, cy + 6, font(700, 20, DISPLAY), INK, 'center');
    text(ctx, lead.name.toUpperCase(), cx, cy + 24, font(500, 10, MONO), MUTED, 'center', 1.2);
  }
  const lx = x + 176, right = x + w - 20;
  languages.forEach((language, i) => {
    const ly = y + 62 + i * 25;
    rr(ctx, lx, ly - 9, 9, 9, 4.5);
    ctx.fillStyle = language.color;
    ctx.fill();
    text(ctx, language.name, lx + 18, ly, font(500, 13, BODY), i === 0 ? INK : SOFT);
    text(ctx, `${(language.share * 100).toFixed(1)}%`, right, ly, font(500, 12, MONO), MUTED, 'right');
  });
}

function codeTile(ctx: Context, box: Box, s: GithubSummary): void {
  tile(ctx, box, 'Lines of code · all time', CYAN);
  const written = s.loc?.written;
  if (!written || written.weeks.length === 0) return pending(ctx, box, 'SYNCING FROM GITHUB ACTIONS');
  const { x, y, w, h } = box;
  text(ctx, 'ALL REPOS · DEDUPED · NO LOCKFILES, GENERATED OR MIRRORS', x + 34, y + 44, font(500, 9, MONO), alpha(MUTED, 0.85), 'left', 1.2);
  const figures: [string, string, string][] = [
    [`+${compact(written.additions)}`, 'added', CYAN],
    [`−${compact(written.deletions)}`, 'removed', PINK],
    [`${written.additions >= written.deletions ? '+' : '−'}${compact(written.additions - written.deletions)}`, 'net', INK],
  ];
  let fx = x + w - 20;
  for (const [value, label, color] of [...figures].reverse()) {
    const cw = Math.max(width(ctx, value, font(600, 18, BODY)), width(ctx, label.toUpperCase(), font(500, 10, MONO), 1.2));
    text(ctx, value, fx, y + 30, font(600, 18, BODY), color, 'right');
    text(ctx, label.toUpperCase(), fx, y + 45, font(500, 10, MONO), MUTED, 'right', 1.2);
    fx -= cw + 26;
  }
  const weeks = written.weeks;
  const cx0 = x + 52 + 44, cx1 = x + w - 20, top = y + 84, bottom = y + h - 32;
  const zero = top + (bottom - top) * 0.72;
  const up = zero - top, down = bottom - zero;
  const max = Math.max(1, ...weeks.map((wk) => wk.additions));
  const scale = (value: number) => Math.sqrt(value / max);
  ctx.setLineDash([2, 4]);
  ctx.lineWidth = 1;
  for (const tick of locTicks(max)) {
    const ty = zero - up * scale(tick);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.moveTo(cx0, ty);
    ctx.lineTo(cx1, ty);
    ctx.stroke();
    text(ctx, compact(tick), x + 44, ty + 3, font(500, 9, MONO), MUTED, 'right');
  }
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(cx0, zero, cx1 - cx0, 1);
  text(ctx, '0', x + 44, zero + 3, font(500, 9, MONO), MUTED, 'right');
  axisBreak(ctx, x + 52, cx0 - 8, zero, [], joinedLabel(s.createdAt));
  const step = (cx1 - cx0) / weeks.length;
  const bw = step * 0.62;
  const peak = weeks.reduce((a, b) => (b.additions > a.additions ? b : a));
  weeks.forEach((week, i) => {
    const bx = cx0 + i * step + (step - bw) / 2;
    if (week.additions > 0) {
      const bh = Math.max(2, up * scale(week.additions));
      const grad = ctx.createLinearGradient(0, zero - bh, 0, zero);
      grad.addColorStop(0, week === peak ? PINK : VIOLET);
      grad.addColorStop(1, CYAN);
      if (week === peak) {
        ctx.shadowColor = alpha(PINK, 0.7);
        ctx.shadowBlur = 12;
      }
      rr(ctx, bx, zero - bh, bw, bh, Math.min(3, bw / 2));
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    if (week.deletions > 0) {
      const dh = Math.min(down - 2, Math.max(2, up * scale(week.deletions)));
      rr(ctx, bx, zero + 2, bw, dh, Math.min(3, bw / 2));
      ctx.fillStyle = alpha(PINK, 0.75);
      ctx.fill();
    }
  });
  const pi = weeks.indexOf(peak);
  const px = cx0 + pi * step + step / 2;
  const py = zero - up;
  const tag = `+${compact(peak.additions)} · ${shortDate(peak.week)}`;
  const tw = width(ctx, tag, font(600, 10, MONO)) + 16;
  rr(ctx, px - bw / 2 - 8 - tw, py - 1, tw, 18, 9);
  ctx.fillStyle = alpha(PINK, 0.16);
  ctx.fill();
  text(ctx, tag, px - bw / 2 - 8 - tw / 2, py + 12, font(600, 10, MONO), PINK, 'center');
  let lastMonth = -1;
  weeks.forEach((week, i) => {
    const month = Number(week.week.slice(5, 7)) - 1;
    if (month !== lastMonth && Number(week.week.slice(8, 10)) <= 7) {
      lastMonth = month;
      if (month % 3 === 0) text(ctx, monthName(week.week), cx0 + i * step, bottom + 18, font(500, 9, MONO), MUTED, 'left');
    }
  });
}

function clockTile(ctx: Context, box: Box, s: GithubSummary): void {
  tile(ctx, box, 'When I commit', VIOLET);
  const hours = s.hours;
  if (!hours || hours.every((value) => value === 0)) return pending(ctx, box, 'SYNCING FROM GITHUB ACTIONS');
  const { x, y, w, h } = box;
  const cx = x + 20 + 84, cy = y + h / 2 + 20, inner = 20, outer = 72;
  const max = Math.max(...hours);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (const r of [inner, (inner + outer) / 2, outer]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const peakHour = hours.indexOf(max);
  hours.forEach((count, hour) => {
    const [a0, a1] = hourSegment(hour, 0.035);
    const r = inner + 4 + (outer - inner - 4) * (count / max);
    const t = count / max;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.arc(cx, cy, inner + 2, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = hour === peakHour ? PINK : alpha(t > 0.6 ? VIOLET : CYAN, 0.3 + 0.6 * t);
    if (hour === peakHour) {
      ctx.shadowColor = alpha(PINK, 0.8);
      ctx.shadowBlur = 10;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  });
  for (const [hour, label] of [[0, '00'], [6, '06'], [12, '12'], [18, '18']] as const) {
    const a = -Math.PI / 2 + (hour / 24) * Math.PI * 2;
    text(ctx, label, cx + Math.cos(a) * (outer + 12), cy + Math.sin(a) * (outer + 12) + 3, font(500, 9, MONO), MUTED, 'center');
  }
  const right = x + w - 20;
  const sample = s.totals.commits ?? hours.reduce((a, b) => a + b, 0);
  const rows: [string, string][] = [[`${String(peakHour).padStart(2, '0')}:00`, 'peak hour'], [`${Math.round(nightShare(hours) * 100)}%`, 'after 22:00'], [NUMBER.format(sample), 'commits']];
  rows.forEach(([value, label], i) => {
    text(ctx, value, right, y + 72 + i * 46, font(600, 18, BODY), i === 0 ? PINK : INK, 'right');
    text(ctx, label.toUpperCase(), right, y + 88 + i * 46, font(500, 10, MONO), MUTED, 'right', 1.2);
  });
}

function pullTile(ctx: Context, box: Box, s: GithubSummary): void {
  tile(ctx, box, 'Pull requests', PINK);
  const { x, y, w, h } = box;
  const rate = s.totals.pullRequests ? s.totals.merged / s.totals.pullRequests : 0;
  const cx = x + 20 + 92, cy = y + h - 52, r = 82;
  ctx.lineCap = 'round';
  ctx.lineWidth = 12;
  ctx.strokeStyle = FAINT;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.stroke();
  const grad = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
  grad.addColorStop(0, VIOLET);
  grad.addColorStop(1, PINK);
  ctx.strokeStyle = grad;
  ctx.shadowColor = alpha(PINK, 0.6);
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, Math.PI + rate * Math.PI);
  ctx.stroke();
  ctx.shadowBlur = 0;
  for (let t = 0; t <= 10; t++) {
    const a = Math.PI + (t / 10) * Math.PI;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
    ctx.lineTo(cx + Math.cos(a) * (r - (t % 5 === 0 ? 22 : 18)), cy + Math.sin(a) * (r - (t % 5 === 0 ? 22 : 18)));
    ctx.stroke();
  }
  text(ctx, `${Math.round(rate * 100)}%`, cx, cy - 8, font(700, 30, DISPLAY), INK, 'center');
  text(ctx, 'MERGED', cx, cy + 12, font(500, 10, MONO), MUTED, 'center', 1.4);
  const gx = x + 240, gw = (x + w - 20 - gx - 16) / 2;
  const stats: [string, string, string][] = [[NUMBER.format(s.totals.pullRequests), 'opened', INK], [NUMBER.format(s.totals.merged), 'merged', PINK], [NUMBER.format(s.totals.reviews), 'reviewed', CYAN], [NUMBER.format(s.totals.issues), 'issues', VIOLET]];
  stats.forEach(([value, label, color], i) => {
    const sx = gx + (i % 2) * (gw + 16), sy = y + 52 + Math.floor(i / 2) * 76;
    rr(ctx, sx, sy, gw, 64, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, sx, sy + 14, 3, 36, 1.5);
    ctx.fill();
    text(ctx, value, sx + 16, sy + 34, font(600, 22, BODY), INK);
    text(ctx, label.toUpperCase(), sx + 16, sy + 52, font(500, 10, MONO), MUTED, 'left', 1.2);
  });
}

export function drawDashboard(ctx: Context, summary: GithubSummary, now: Date): void {
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#06070b';
  ctx.fillRect(0, 0, DASHBOARD_WIDTH, DASHBOARD_HEIGHT);
  for (const [cx, cy, r, color, a] of [[120, -60, 760, PINK, 0.13], [DASHBOARD_WIDTH - 80, DASHBOARD_HEIGHT + 80, 820, CYAN, 0.11], [DASHBOARD_WIDTH * 0.55, DASHBOARD_HEIGHT * 0.2, 520, VIOLET, 0.06]] as const) {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    glow.addColorStop(0, alpha(color, a));
    glow.addColorStop(1, alpha(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, DASHBOARD_WIDTH, DASHBOARD_HEIGHT);
  }
  header(ctx, summary, now);
  const { tiles } = bento(DASHBOARD_WIDTH, DASHBOARD_HEIGHT, MARGIN, GAP);
  rankTile(ctx, tiles.rank, summary, now);
  heroTile(ctx, tiles.hero, summary);
  streakTile(ctx, tiles.streak, summary, now);
  trophyTile(ctx, tiles.trophies, summary);
  languageTile(ctx, tiles.languages, summary);
  codeTile(ctx, tiles.code, summary);
  clockTile(ctx, tiles.clock, summary);
  pullTile(ctx, tiles.pulls, summary);
}
