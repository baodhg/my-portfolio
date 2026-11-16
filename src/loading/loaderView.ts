import type { Mode } from '../scene/manifest.ts';
import type { Download } from './downloads.ts';
import { formatBytes, formatEta, formatPercent, formatRate, shortGpuName } from './format.ts';
import { approach, type FileStage, type LaterPhase, type Progress } from './progress.ts';

const PHASE_ROWS: readonly { phase: LaterPhase; label: string }[] = [
  { phase: 'upload', label: 'GPU upload' },
  { phase: 'compile', label: 'shader compile' },
  { phase: 'warmup', label: 'warm-up' },
];
const STATS_EVERY_MS = 250;
const SCROLL_MARGIN = 36;
const ROW_STAGGER_MS = 40;
const STAGGERED_ROWS = 14;
const PARALLAX_PX = 12;
const PARALLAX_EASE = 0.08;
const GLOW_REACH_PX = 120;
const LEAVE_MS = 900;

type RowState = 'queued' | 'active' | 'done' | 'failed';

interface Row {
  id: string;
  item: HTMLLIElement;
  size: HTMLElement;
  state: HTMLElement;
  render: (progress: Progress) => void;
}

export interface LoaderView {
  track(progress: Progress, downloads: readonly Download[], build: string): void;
  fail(reason: string, id?: string): void;
  finished(): Promise<void>;
  awaitEnter(): Promise<void>;
  leave(): void;
  chosenMode(): Mode;
  onModeChange(listener: (mode: Mode) => void): void;
}

function part<T extends HTMLElement>(root: HTMLElement, name: string): T {
  const element = root.querySelector<T>(`[data-loader="${name}"]`);
  if (!element) throw new Error(`The loader is missing its ${name}`);
  return element;
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

function setState(item: HTMLElement, state: RowState): void {
  if (item.dataset.state !== state) item.dataset.state = state;
}

function makeRow(id: string, name: string, tag: string | null): Omit<Row, 'render'> {
  const item = document.createElement('li');
  item.className = 'file';
  item.dataset.state = 'queued';
  const mark = document.createElement('i');
  mark.className = 'file-mark';
  const label = document.createElement('span');
  label.className = 'file-name';
  label.textContent = name;
  if (tag) {
    const small = document.createElement('small');
    small.className = 'file-tag';
    small.textContent = tag;
    label.append(' ', small);
  }
  const size = document.createElement('span');
  size.className = 'file-size';
  const state = document.createElement('span');
  state.className = 'file-state';
  item.append(mark, label, size, state);
  return { id, item, size, state };
}

const STAGE_TO_ROW: Record<FileStage, RowState> = { queued: 'queued', loading: 'active', processing: 'active', done: 'done' };

function fileRow(download: Download): Row {
  const row = makeRow(download.id, download.label, download.kind === 'model' ? 'glb' : 'exr');
  const working = download.kind === 'model' ? 'parsing' : 'decoding';
  const finished = download.kind === 'model' ? 'ready' : 'decoded';
  return {
    ...row,
    render(progress) {
      const stage = progress.fileState(download.id) ?? 'queued';
      const { loaded, expected } = progress.fileBytes(download.id);
      setState(row.item, STAGE_TO_ROW[stage]);
      setText(row.size, formatBytes(download.bytes ?? (expected > 0 ? expected : null)));
      const share = expected > 0 ? Math.min(1, loaded / expected) : 0;
      row.item.style.setProperty('--file-progress', String(stage === 'loading' ? share : stage === 'queued' ? 0 : 1));
      setText(row.state, stage === 'queued' ? 'queued' : stage === 'loading' ? `${formatPercent(share)}%` : stage === 'processing' ? working : finished);
    },
  };
}

function phaseRow(phase: LaterPhase, label: string): Row {
  const row = makeRow(`phase:${phase}`, label, null);
  return {
    ...row,
    render(progress) {
      const { done, count } = progress.stepOf(phase);
      const complete = count > 0 && done >= count;
      setState(row.item, complete ? 'done' : done > 0 ? 'active' : 'queued');
      setText(row.size, count > 1 ? `${Math.min(done, count)} / ${count}` : '');
      row.item.style.setProperty('--file-progress', count > 0 ? String(Math.min(1, done / count)) : '0');
      setText(row.state, complete ? 'done' : done > 0 ? 'running' : 'queued');
    },
  };
}

function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return '';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return shortGpuName(raw);
  } catch {
    return '';
  }
}

interface PointerLight {
  rest(): void;
  stop(): void;
}

function mountPointerLight(root: HTMLElement, glass: HTMLElement): PointerLight {
  const inactive = { rest() {}, stop() {} };
  if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return inactive;
  let targetX = 0;
  let targetY = 0;
  let x = 0;
  let y = 0;
  let frame = 0;
  const easeParallax = () => {
    x += (targetX - x) * PARALLAX_EASE;
    y += (targetY - y) * PARALLAX_EASE;
    root.style.setProperty('--shift-x', `${(-x * PARALLAX_PX).toFixed(2)}px`);
    root.style.setProperty('--shift-y', `${(-y * PARALLAX_PX).toFixed(2)}px`);
    frame = Math.abs(targetX - x) + Math.abs(targetY - y) > 0.002 ? requestAnimationFrame(easeParallax) : 0;
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(easeParallax);
  };
  const move = (event: PointerEvent) => {
    const rect = glass.getBoundingClientRect();
    glass.style.setProperty('--px', `${(event.clientX - rect.left).toFixed(0)}px`);
    glass.style.setProperty('--py', `${(event.clientY - rect.top).toFixed(0)}px`);
    const outside = Math.max(rect.left - event.clientX, event.clientX - rect.right, rect.top - event.clientY, event.clientY - rect.bottom, 0);
    glass.style.setProperty('--glow', (1 - Math.min(1, outside / GLOW_REACH_PX)).toFixed(3));
    targetX = (event.clientX / window.innerWidth) * 2 - 1;
    targetY = (event.clientY / window.innerHeight) * 2 - 1;
    schedule();
  };
  const leave = () => {
    glass.style.setProperty('--glow', '0');
    targetX = 0;
    targetY = 0;
    schedule();
  };
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerleave', leave);
  return {
    rest: leave,
    stop() {
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerleave', leave);
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}

function statSpans(values: readonly (readonly [string, string])[]): HTMLElement[] {
  return values.map(([value, unit]) => {
    const span = document.createElement('span');
    const bold = document.createElement('b');
    bold.textContent = value;
    span.append(bold);
    if (unit) span.append(` ${unit}`);
    return span;
  });
}

export function mountLoader(root: HTMLElement): LoaderView {
  const ring = part<HTMLElement>(root, 'ring');
  const percent = part<HTMLElement>(root, 'percent');
  const files = part<HTMLOListElement>(root, 'files');
  const stats = part<HTMLElement>(root, 'stats');
  const build = part<HTMLElement>(root, 'build');
  const error = part<HTMLElement>(root, 'error');
  const reason = part<HTMLElement>(root, 'reason');
  const retry = part<HTMLButtonElement>(root, 'retry');
  const enter = part<HTMLButtonElement>(root, 'enter');
  const glass = root.querySelector<HTMLElement>('.glass') ?? root;
  const light = mountPointerLight(root, glass);
  const gpu = gpuName();
  const page = document.documentElement;
  let rows: Row[] = [];
  let shown = 0;
  let failed = false;
  let lastFrame = performance.now();
  let lastStats = -Infinity;
  let reachedFull: (() => void) | null = null;
  const full = new Promise<void>((resolve) => {
    reachedFull = resolve;
  });

  retry.addEventListener('click', () => window.location.reload());

  const modeListeners: ((mode: Mode) => void)[] = [];
  const modeButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-open-mode]')];
  const chosenMode = (): Mode => (page.dataset.mode === 'night' ? 'night' : 'day');
  const syncModeButtons = () => {
    for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.openMode === chosenMode()));
  };
  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      page.dataset.mode = button.dataset.openMode === 'night' ? 'night' : 'day';
      syncModeButtons();
      for (const listener of modeListeners) listener(chosenMode());
    });
  }
  syncModeButtons();

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function keepActiveInView(): void {
    const next = rows.find((row) => row.item.dataset.state !== 'done');
    if (!next) return;
    const top = Math.max(0, next.item.offsetTop - files.offsetTop - SCROLL_MARGIN);
    if (Math.abs(files.scrollTop - top) > 2) files.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
  }

  function renderStats(progress: Progress, now: number): void {
    const stalled = progress.stalled(now);
    const loaded = progress.loadedBytes();
    const total = progress.totalBytes();
    const values: (readonly [string, string])[] =
      loaded >= total
        ? [[formatBytes(total), 'downloaded']]
        : [
            [`${formatBytes(loaded)} / ${formatBytes(total)}`, ''],
            [formatRate(progress.rate(now)), ''],
            [stalled ? 'waiting for the network' : formatEta(progress.eta(now)), stalled ? '' : 'left'],
          ];
    values.push(['WebGL 2', '']);
    if (gpu) values.push([gpu, '']);
    stats.replaceChildren(...statSpans(values));
  }

  return {
    track(progress, downloads, buildName) {
      setText(build, buildName);
      rows = [...downloads.map(fileRow), ...PHASE_ROWS.map(({ phase, label }) => phaseRow(phase, label))];
      rows.forEach((row, index) => row.item.style.setProperty('--row-delay', `${Math.min(index, STAGGERED_ROWS) * ROW_STAGGER_MS}ms`));
      files.replaceChildren(...rows.map((row) => row.item));
      const frame = (now: number) => {
        if (failed) return;
        const delta = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
        lastFrame = now;
        shown = approach(shown, progress.target(), delta);
        root.style.setProperty('--progress', shown.toFixed(4));
        const value = formatPercent(shown);
        setText(percent, value);
        ring.setAttribute('aria-valuenow', value);
        for (const row of rows) row.render(progress);
        if (now - lastStats > STATS_EVERY_MS) {
          lastStats = now;
          renderStats(progress, now);
          keepActiveInView();
        }
        if (shown >= 1) {
          renderStats(progress, now);
          reachedFull?.();
          return;
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    },
    fail(message, id) {
      failed = true;
      const culprit = id ? rows.find((row) => row.id === id)?.item : rows.length === 0 ? (files.querySelector<HTMLElement>('.file') ?? undefined) : undefined;
      for (const item of files.querySelectorAll<HTMLElement>('.file')) {
        if (item.dataset.state === 'done') continue;
        const failedHere = item === culprit;
        setState(item, failedHere ? 'failed' : 'queued');
        const state = item.querySelector<HTMLElement>('.file-state');
        if (state) setText(state, failedHere ? 'failed' : 'stopped');
      }
      const name = culprit?.querySelector('.file-name')?.firstChild?.textContent?.trim();
      const headline = document.createElement('span');
      headline.textContent = name ? `Could not load ${name}.` : 'The room could not load.';
      const detail = document.createElement('small');
      detail.textContent = message;
      reason.replaceChildren(headline, detail);
      error.hidden = false;
      retry.focus();
    },
    finished: () => full,
    awaitEnter() {
      root.classList.add('is-ready');
      enter.hidden = false;
      enter.focus({ preventScroll: true });
      return new Promise<void>((resolve) => enter.addEventListener('click', () => resolve(), { once: true }));
    },
    leave() {
      light.rest();
      light.stop();
      root.classList.add('is-ready', 'is-leaving');
      root.inert = true;
      window.setTimeout(() => root.classList.add('is-gone'), LEAVE_MS);
    },
    chosenMode,
    onModeChange(listener) {
      modeListeners.push(listener);
    },
  };
}
