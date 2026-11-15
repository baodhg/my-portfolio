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
  dismiss(): void;
  chosenMode(): Mode;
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

  const modeButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-open-mode]')];
  const chosenMode = (): Mode => (page.dataset.mode === 'night' ? 'night' : 'day');
  const syncModeButtons = () => {
    for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.openMode === chosenMode()));
  };
  for (const button of modeButtons) {
    button.addEventListener('click', () => {
      page.dataset.mode = button.dataset.openMode === 'night' ? 'night' : 'day';
      syncModeButtons();
    });
  }
  syncModeButtons();

  function keepActiveInView(): void {
    const next = rows.find((row) => row.item.dataset.state !== 'done');
    if (!next) return;
    const top = Math.max(0, next.item.offsetTop - files.offsetTop - SCROLL_MARGIN);
    if (Math.abs(files.scrollTop - top) > 2) files.scrollTo({ top, behavior: 'smooth' });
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
      const culprit = (id ? rows.find((row) => row.id === id) : undefined)?.item ?? files.querySelector<HTMLElement>('.file');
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
    dismiss() {
      root.classList.add('is-gone');
      root.setAttribute('aria-hidden', 'true');
    },
    chosenMode,
  };
}
