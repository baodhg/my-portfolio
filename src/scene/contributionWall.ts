import { BoxGeometry, CanvasTexture, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { Object3D, Raycaster } from 'three';

import { BODY, INK, MONO, MONTHS, NUMBER, PINK, compact, font, githubMark, rr, text, width, type Context } from '../canvas/paint.ts';
import type { GithubDay, GithubSummary } from '../github/summary.ts';
import { weekdayOf } from './github/charts.ts';
import { sharpen } from './liveScreen.ts';

export const PANEL = { left: -2.36, low: 1.32, width: 1.09, height: 0.4, face: 0.57 };
const GAP_COLUMNS = 5;
const MARGIN = 0.04;
const TOP_OFFSET = 0.168;
const LABEL_PX_PER_M = 2000;
const SOFT_INK = '#8fa3c2';
const LEVEL_COLORS: [string, number][] = [['#232b3b', 1.0], ['#0e4b63', 1.1], ['#1592c2', 1.25], ['#6c7bff', 1.4], ['#ff3d8b', 1.55]];
const TODAY: [string, number] = [PINK, 2.4];

export interface WallCell extends GithubDay {
  x: number;
  height: number;
  depth: number;
  today: boolean;
}

export function wallGrid(weekCount: number): { pitch: number; cell: number; top: number; columnX: (index: number) => number; gapFrom: number; gapTo: number } {
  const pitch = (PANEL.width - 2 * MARGIN - 0.012) / (weekCount + GAP_COLUMNS - 1);
  const cell = pitch * 0.78;
  const left = PANEL.left + MARGIN + cell / 2;
  const top = PANEL.low + PANEL.height - TOP_OFFSET;
  return {
    pitch,
    cell,
    top,
    columnX: (index) => left + (GAP_COLUMNS + index) * pitch,
    gapFrom: left - cell / 2,
    gapTo: left + (GAP_COLUMNS - 1) * pitch - cell / 2,
  };
}

export function cellDepth(level: number, today: boolean): number {
  if (today) return 0.04;
  return level === 0 ? 0.002 : 0.004 + 0.007 * level;
}

export function wallCells(weeks: GithubDay[][]): WallCell[] {
  const grid = wallGrid(weeks.length);
  const today = weeks.flat().at(-1)?.date;
  return weeks.flatMap((week, column) =>
    week.map((day) => {
      const isToday = day.date === today;
      return { ...day, x: grid.columnX(column), height: grid.top - weekdayOf(day.date) * grid.pitch, depth: cellDepth(day.level, isToday), today: isToday };
    }),
  );
}

function linearColor(hex: string, strength: number): Color {
  return new Color().setStyle(hex, SRGBColorSpace).multiplyScalar(strength);
}

function drawLabels(ctx: Context, summary: GithubSummary): void {
  const px = (x: number) => (x - PANEL.left) * LABEL_PX_PER_M;
  const pz = (z: number) => (PANEL.low + PANEL.height - z) * LABEL_PX_PER_M;
  const size = (meters: number) => meters * LABEL_PX_PER_M;
  const grid = wallGrid(summary.weeks.length);
  const high = PANEL.low + PANEL.height;
  const right = grid.columnX(summary.weeks.length - 1) + grid.cell / 2;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.textBaseline = 'middle';
  const joined = new Date(summary.createdAt);
  const since = `${MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()}`;
  text(ctx, `${NUMBER.format(summary.totals.contributions)} contributions since ${since}`, px(grid.gapFrom), pz(high - 0.062), font(700, size(0.038), BODY), INK);
  const url = `github.com/${summary.login}`;
  text(ctx, url, px(right), pz(high - 0.062), font(500, size(0.024), BODY), SOFT_INK, 'right');
  const urlWidth = width(ctx, url, font(500, size(0.024), BODY));
  githubMark(ctx, px(right) - urlWidth - size(0.02), pz(high - 0.0605), size(0.024), INK);
  text(ctx, since.toUpperCase(), px(grid.gapFrom), pz(grid.top + 0.022), font(500, size(0.0115), MONO), INK, 'left', 1.1 * size(0.0115) * 0.1);
  if (summary.dormant) text(ctx, `${Math.round(summary.dormant.weeks / 52)} YRS · ${summary.dormant.contributions} CONTRIB.`, px(grid.gapFrom), pz(grid.top - 6 * grid.pitch - 0.02), font(500, size(0.0095), MONO), SOFT_INK, 'left', 1.1 * size(0.0095) * 0.1);
  let seen = -1;
  summary.weeks.forEach((week, column) => {
    const first = week[0];
    if (!first) return;
    const date = new Date(`${first.date}T00:00:00Z`);
    if (date.getUTCMonth() !== seen && date.getUTCDate() <= 7) {
      seen = date.getUTCMonth();
      const name = seen === 0 ? `Jan '${String(date.getUTCFullYear()).slice(2)}` : (MONTHS[seen] ?? '');
      text(ctx, name, px(grid.columnX(column) - grid.cell / 2), pz(grid.top + 0.022), font(500, size(0.0115), BODY), SOFT_INK);
    }
  });
  const middle = pz(grid.top - 3 * grid.pitch);
  ctx.fillStyle = '#0e4b63';
  ctx.fillRect(px(grid.gapFrom), middle - size(0.0008), px(grid.gapTo) - px(grid.gapFrom), size(0.0016));
  ctx.strokeStyle = SOFT_INK;
  ctx.lineWidth = size(0.0018);
  for (const offset of [0.4, 0.55]) {
    const tx = px(grid.gapFrom + (grid.gapTo - grid.gapFrom) * offset);
    ctx.beginPath();
    ctx.moveTo(tx - size(0.0021), middle + size(0.012));
    ctx.lineTo(tx + size(0.0021), middle - size(0.012));
    ctx.stroke();
  }
  const written = summary.loc?.written;
  const net = written ? written.additions - written.deletions : null;
  const columns: [string, string][] = [
    [String(summary.streak.longest.length), 'DAY STREAK'],
    [summary.rank.level, `RANK · TOP ${Math.round(summary.rank.percentile)}%`],
    [NUMBER.format(summary.totals.pullRequests), 'PULL REQUESTS'],
    [net === null ? '—' : `${net >= 0 ? '+' : '−'}${compact(net).toUpperCase()}`, 'LINES OF CODE'],
  ];
  const footer = PANEL.low + 0.07;
  const span = (right - grid.gapFrom) / columns.length;
  columns.forEach(([value, caption], index) => {
    const left = grid.gapFrom + index * span;
    text(ctx, value, px(left), pz(footer + 0.012), font(700, size(0.034), BODY), INK);
    text(ctx, caption, px(left), pz(footer - 0.022), font(500, size(0.013), MONO), SOFT_INK, 'left', 1.15 * size(0.013) * 0.1);
    if (index) {
      rr(ctx, px(left - 0.018) - size(0.0006), pz(footer - 0.003) - size(0.025), size(0.0012), size(0.05), size(0.0004));
      ctx.fillStyle = SOFT_INK;
      ctx.fill();
    }
  });
}

export interface ContributionWall {
  show(summary: GithubSummary): void;
  pick(ray: Raycaster): WallCell | null;
}

export function createContributionWall(room: Object3D): ContributionWall {
  let cells: WallCell[] = [];
  let weekCount = 1;
  let mesh: InstancedMesh | null = null;
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  let labels: Mesh | null = null;

  function buildCells(): void {
    if (mesh) {
      room.remove(mesh);
      mesh.geometry.dispose();
    }
    const material = new MeshBasicMaterial({ color: 0xffffff });
    mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), material, cells.length);
    mesh.name = 'github_wall_cells';
    const matrix = new Matrix4();
    const cellSize = wallGrid(weekCount).cell;
    cells.forEach((cell, index) => {
      matrix.makeScale(cellSize, cellSize, cell.depth).setPosition(cell.x, cell.height, -PANEL.face + cell.depth / 2);
      mesh?.setMatrixAt(index, matrix);
      const [hex, strength] = cell.today ? TODAY : (LEVEL_COLORS[cell.level] ?? LEVEL_COLORS[0] ?? ['#1a242b', 0.25]);
      mesh?.setColorAt(index, linearColor(hex, strength));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    room.add(mesh);
  }

  return {
    show(summary) {
      weekCount = Math.max(1, summary.weeks.length);
      cells = wallCells(summary.weeks);
      buildCells();
      if (!canvas) return;
      canvas.width = Math.round(PANEL.width * LABEL_PX_PER_M);
      canvas.height = Math.round(PANEL.height * LABEL_PX_PER_M);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawLabels(ctx, summary);
      if (!labels) {
        const texture = sharpen(new CanvasTexture(canvas));
        texture.colorSpace = SRGBColorSpace;
        labels = new Mesh(new PlaneGeometry(PANEL.width, PANEL.height), new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false }));
        labels.name = 'github_wall_labels';
        labels.position.set(PANEL.left + PANEL.width / 2, PANEL.low + PANEL.height / 2, -PANEL.face + 0.0008);
        room.add(labels);
      } else {
        const map = (labels.material as MeshBasicMaterial).map;
        if (map) map.needsUpdate = true;
      }
    },
    pick(ray) {
      if (!mesh) return null;
      const hit = ray.intersectObject(mesh, false)[0];
      return hit && hit.instanceId !== undefined ? (cells[hit.instanceId] ?? null) : null;
    },
  };
}
