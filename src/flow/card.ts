import type { FlowCard, RecordIcon } from './summary.ts';

export const CARD_WIDTH = 1600;
export const CARD_HEIGHT = 900;
export const CARD_EDGE = 80;
const MARGIN = 96;
const BAND = 44;
const GAP = 28;
const WHITE = '#f6f8ff';
const SOFT = 'rgba(232, 238, 252, 0.82)';
const FAINT = 'rgba(226, 232, 250, 0.56)';
const ICE = '#cfe0ff';
const GREEN = '#5cf0a6';
const AMBER = '#ffcf6e';
const PANEL = 'rgba(20, 24, 32, 0.28)';
const DISPLAY = 'Unbounded, "Segoe UI", sans-serif';
const BODY = 'Inter, "Segoe UI", sans-serif';
const MONO = '"JetBrains Mono", Consolas, monospace';

const AGENTS: Record<string, { name: string; color: string }> = {
  claude: { name: 'Claude Code', color: '#f0a47e' },
  codex: { name: 'Codex', color: '#9cc3ff' },
  agy: { name: 'Antigravity', color: '#c9a8ff' },
  gemini: { name: 'Gemini CLI', color: '#7fdccf' },
  grok: { name: 'Grok', color: '#e8ecf4' },
  cursor: { name: 'Cursor', color: '#ffd479' },
  other: { name: 'Other', color: '#8d96a8' },
};
const SPARE_COLORS = ['#ff9ec7', '#b8e986', '#7ad3ff', '#f7b267', '#d4a5ff'];

const ICONS: Record<RecordIcon | 'chart' | 'terminal' | 'spark' | 'clock', string[]> = {
  download: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 20h16'],
  trophy: ['M8 4h8v6a4 4 0 0 1-8 0z', 'M8 6H5a3 3 0 0 0 3.5 4', 'M16 6h3a3 3 0 0 1-3.5 4', 'M12 14v4', 'M8 21h8', 'M10 18h4'],
  tag: ['M3 12V4h8l10 10-8 8z', 'M7.5 7.5h.01'],
  merge: ['M6 7v14', 'M6 9c0 4 4 6 10 6', 'M6 5m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', 'M18 15m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],
  chart: ['M4 20V4', 'M4 20h16', 'M8 16v-5', 'M12 16V8', 'M16 16v-3'],
  terminal: ['M4 6l6 6-6 6', 'M12 18h8'],
  spark: ['M12 3v4', 'M12 17v4', 'M3 12h4', 'M17 12h4', 'M6 6l2.5 2.5', 'M15.5 15.5L18 18', 'M6 18l2.5-2.5', 'M15.5 8.5L18 6'],
  clock: ['M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0', 'M12 7v5l3 2'],
};

export function agentStyle(id: string): { name: string; color: string } {
  const known = AGENTS[id];
  if (known) return known;
  const hash = [...id].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);
  return { name: id.charAt(0).toUpperCase() + id.slice(1), color: SPARE_COLORS[hash % SPARE_COLORS.length]! };
}

export function cardLayout() {
  const header = CARD_EDGE;
  const footer = CARD_HEIGHT - CARD_EDGE - BAND;
  const top = header + BAND + GAP;
  const bottom = footer - GAP;
  const right = { x: 640, width: CARD_WIDTH - MARGIN - 640 };
  const chart = { y: top, height: 236 };
  const skills = { y: top + chart.height + 16, height: bottom - (top + chart.height + 16) };
  return { header, footer, top, bottom, right, chart, skills };
}

type Paint = CanvasRenderingContext2D;

function icon(context: Paint, name: keyof typeof ICONS, x: number, y: number, size: number, color: string, width = 2.2): void {
  context.save();
  context.translate(x, y);
  context.scale(size / 24, size / 24);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const path of ICONS[name]) context.stroke(new Path2D(path));
  context.restore();
}

function label(context: Paint, text: string, x: number, y: number, size = 20): number {
  context.font = `600 ${size}px ${MONO}`;
  context.fillStyle = FAINT;
  context.fillText(text.toUpperCase(), x, y);
  return context.measureText(text.toUpperCase()).width;
}

function glow(context: Paint, text: string, x: number, y: number, size: number, family = BODY): number {
  context.save();
  context.font = `700 ${size}px ${family}`;
  context.shadowColor = 'rgba(207, 224, 255, 0.6)';
  context.shadowBlur = 24;
  context.fillStyle = WHITE;
  context.fillText(text, x, y);
  const width = context.measureText(text).width;
  context.restore();
  return width;
}

function rounded(context: Paint, x: number, y: number, width: number, height: number, radius: number, fill: string): void {
  context.fillStyle = fill;
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fill();
}

function dot(context: Paint, x: number, y: number, radius: number, fill: string): void {
  context.fillStyle = fill;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function header(context: Paint, position: string): void {
  const y = CARD_EDGE + 14;
  context.textBaseline = 'middle';
  dot(context, MARGIN + 9, y, 9, GREEN);
  context.font = `600 28px ${BODY}`;
  context.fillStyle = WHITE;
  context.fillText('baodhg', MARGIN + 32, y);
  const brand = context.measureText('baodhg').width;
  context.font = `500 28px ${BODY}`;
  context.fillStyle = FAINT;
  context.fillText('Projects', MARGIN + 32 + brand + 20, y);
  context.textAlign = 'right';
  context.font = `500 22px ${MONO}`;
  context.fillText(position, CARD_WIDTH - MARGIN, y);
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
}

function footer(context: Paint, card: FlowCard): void {
  const y = cardLayout().footer;
  const pills: { kind: 'live' | 'terminal' | 'spark' | 'clock'; text: string }[] = [{ kind: 'live', text: card.live ? 'LIVE' : 'CACHED' }];
  if (card.sessions > 0) pills.push({ kind: 'terminal', text: `${card.sessions.toLocaleString('en-US')} sessions` }, { kind: 'spark', text: `${card.skillCount} skills` });
  if (card.syncedAt) pills.push({ kind: 'clock', text: `synced ${card.syncedAt}` });
  let x = MARGIN;
  context.font = `600 20px ${MONO}`;
  for (const pill of pills) {
    const width = context.measureText(pill.text).width + 70;
    const tone = card.live ? GREEN : AMBER;
    rounded(context, x, y, width, BAND, BAND / 2, pill.kind === 'live' ? (card.live ? 'rgba(92, 240, 166, 0.16)' : 'rgba(255, 207, 110, 0.16)') : 'rgba(20, 24, 32, 0.30)');
    if (pill.kind === 'live') {
      dot(context, x + 28, y + BAND / 2, 7, tone);
      context.strokeStyle = card.live ? 'rgba(92, 240, 166, 0.45)' : 'rgba(255, 207, 110, 0.45)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x + 28, y + BAND / 2, 13, 0, Math.PI * 2);
      context.stroke();
    } else icon(context, pill.kind, x + 16, y + 10, 24, FAINT, 2.4);
    context.fillStyle = pill.kind === 'live' ? tone : SOFT;
    context.fillText(pill.text, x + 50, y + 29);
    x += width + 14;
  }
}

function records(context: Paint, card: FlowCard): void {
  const { top, bottom } = cardLayout();
  glow(context, 'FLOW', MARGIN - 4, top + 76, 92, DISPLAY);
  context.font = `500 24px ${BODY}`;
  context.fillStyle = SOFT;
  context.fillText('Workflow harness for coding agents', MARGIN, top + 118);
  const first = top + 150;
  const step = (bottom - first - 74) / 3;
  card.records.forEach((record, index) => {
    const y = first + index * step;
    rounded(context, MARGIN, y, 64, 64, 18, PANEL);
    icon(context, record.icon, MARGIN + 14, y + 14, 36, record.highlight ? GREEN : ICE);
    label(context, record.label, MARGIN + 88, y + 18, 18);
    const width = glow(context, record.value, MARGIN + 86, y + 72, 54);
    context.font = `500 22px ${BODY}`;
    context.fillStyle = FAINT;
    context.fillText(record.note, MARGIN + 86 + width + 14, y + 70);
  });
}

function downloads(context: Paint, card: FlowCard): void {
  const { right, chart } = cardLayout();
  rounded(context, right.x, chart.y, right.width, chart.height, 30, PANEL);
  icon(context, 'chart', right.x + 28, chart.y + 22, 26, FAINT, 2.4);
  label(context, 'Downloads per day', right.x + 64, chart.y + 43);
  if (card.days.some((day) => day.release)) {
    context.font = `500 20px ${BODY}`;
    dot(context, right.x + right.width - 150, chart.y + 36, 7, GREEN);
    context.fillStyle = FAINT;
    context.fillText('release day', right.x + right.width - 136, chart.y + 43);
  }
  const x0 = right.x + 28;
  const x1 = right.x + right.width - 28;
  const base = chart.y + chart.height - 48;
  const ceiling = chart.y + 70;
  if (!card.days.length || !card.peak) {
    context.font = `500 24px ${BODY}`;
    context.fillStyle = FAINT;
    context.fillText('No downloads yet', x0, (base + ceiling) / 2);
    return;
  }
  const slot = (x1 - x0) / card.days.length;
  card.days.forEach((day, index) => {
    const height = Math.max(3, (base - ceiling) * Math.sqrt(day.downloads / card.peak!.downloads));
    rounded(context, x0 + index * slot + 2, base - height, Math.max(2, slot - 4), height, Math.min(3, slot / 2), day.release ? GREEN : 'rgba(207, 224, 255, 0.42)');
  });
  context.font = `500 18px ${MONO}`;
  context.fillStyle = FAINT;
  card.axis.forEach((tick, order) => {
    const last = order === card.axis.length - 1 && order > 0;
    context.textAlign = order === 0 ? 'left' : last ? 'right' : 'center';
    context.fillText(tick.text, order === 0 ? x0 : last ? x1 : x0 + tick.index * slot + slot / 2, base + 30);
  });
  context.textAlign = 'left';
  context.font = `700 22px ${BODY}`;
  context.fillStyle = WHITE;
  const peakX = x0 + card.peak.index * slot + slot + 6;
  context.textAlign = peakX > x1 - 80 ? 'right' : 'left';
  context.fillText(Math.round(card.peak.shown ?? card.peak.downloads).toLocaleString('en-US'), context.textAlign === 'right' ? x0 + card.peak.index * slot - 6 : peakX, ceiling + 16);
  context.textAlign = 'left';
}

function skills(context: Paint, card: FlowCard): void {
  const { right, skills: box } = cardLayout();
  rounded(context, right.x, box.y, right.width, box.height, 30, PANEL);
  icon(context, 'terminal', right.x + 28, box.y + 20, 26, FAINT, 2.6);
  const title = label(context, 'Skill sessions', right.x + 64, box.y + 41);
  context.font = `600 18px ${MONO}`;
  const range = '30 DAYS';
  const chipX = right.x + 64 + title + 18;
  rounded(context, chipX, box.y + 18, context.measureText(range).width + 24, 30, 15, 'rgba(207, 224, 255, 0.14)');
  context.fillStyle = SOFT;
  context.fillText(range, chipX + 12, box.y + 39);
  if (!card.skills.length) {
    context.font = `500 24px ${BODY}`;
    context.fillStyle = FAINT;
    context.fillText('Waiting for the first shared sessions', right.x + 28, box.y + box.height / 2 + 8);
    return;
  }
  let x = right.x + 28;
  const legendY = box.y + 64;
  context.font = `600 18px ${BODY}`;
  for (const agent of card.agents) {
    const style = agentStyle(agent.id);
    const text = `${style.name}  ${agent.share}%`;
    const width = context.measureText(text).width + 44;
    rounded(context, x, legendY, width, 30, 15, 'rgba(20, 24, 32, 0.30)');
    dot(context, x + 16, legendY + 15, 6, style.color);
    context.fillStyle = SOFT;
    context.fillText(text, x + 30, legendY + 21);
    x += width + 10;
  }
  const rowsTop = box.y + 112;
  const row = (box.height - 112 - 16) / Math.max(card.skills.length, 6);
  const barX = right.x + 28 + 196;
  const barEnd = right.x + right.width - 110;
  const most = Math.max(1, card.most ?? Math.max(...card.skills.map((skill) => skill.total)));
  card.skills.forEach((skill, index) => {
    const y = rowsTop + index * row;
    context.font = `500 20px ${MONO}`;
    context.fillStyle = SOFT;
    context.fillText(skill.name, right.x + 28, y + 19);
    rounded(context, barX, y + 5, barEnd - barX, 16, 8, 'rgba(207, 224, 255, 0.10)');
    const full = ((barEnd - barX) * skill.total) / most;
    context.save();
    context.beginPath();
    context.roundRect(barX, y + 5, full, 16, 8);
    context.clip();
    let start = barX;
    const counted = Math.max(1, skill.parts.reduce((total, part) => total + part.count, 0));
    for (const part of skill.parts) {
      const width = (full * part.count) / counted;
      context.fillStyle = agentStyle(part.agent).color;
      context.fillRect(start, y + 5, width, 16);
      start += width;
    }
    if (!skill.parts.length) {
      context.fillStyle = ICE;
      context.fillRect(barX, y + 5, full, 16);
    }
    context.restore();
    context.font = `700 22px ${BODY}`;
    context.fillStyle = WHITE;
    context.textAlign = 'right';
    context.fillText(skill.total.toLocaleString('en-US'), right.x + right.width - 56, y + 21);
    context.textAlign = 'left';
    icon(context, 'terminal', right.x + right.width - 50, y + 3, 20, FAINT, 2.6);
  });
}

export function drawFlowCard(context: Paint, card: FlowCard | null, position: string): void {
  context.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  header(context, position);
  if (!card) {
    const { top } = cardLayout();
    glow(context, 'FLOW', MARGIN - 4, top + 76, 92, DISPLAY);
    context.font = `500 28px ${BODY}`;
    context.fillStyle = SOFT;
    context.fillText('Fetching live numbers…', MARGIN, top + 140);
    return;
  }
  records(context, card);
  downloads(context, card);
  skills(context, card);
  footer(context, card);
}
