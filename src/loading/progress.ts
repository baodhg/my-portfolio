import { stepToward } from '../scene/transition.ts';
import type { Download } from './downloads.ts';

export type Phase = 'fetch' | 'decode' | 'upload' | 'compile' | 'warmup';
export type LaterPhase = Exclude<Phase, 'fetch'>;

export const PHASE_WEIGHTS: Readonly<Record<Phase, number>> = {
  fetch: 0.7,
  decode: 0.1,
  upload: 0.05,
  compile: 0.1,
  warmup: 0.05,
};

const UNKNOWN_FILE_BYTES = 1_000_000;
const RATE_WINDOW_MS = 3000;
const STALL_MS = 20_000;
const SETTLE_SECONDS = 0.35;
const CRAWL_SECONDS = 2.5;

interface FileState {
  planned: number | null;
  reported: number | null;
  loaded: number;
  done: boolean;
  processed: boolean;
}

export type FileStage = 'queued' | 'loading' | 'processing' | 'done';

export interface StepCount {
  done: number;
  count: number;
}

export interface Progress {
  received(id: string, loaded: number, total: number | null, now: number): void;
  finished(id: string, now: number): void;
  processed(id: string): void;
  step(phase: LaterPhase, done: number, count: number): void;
  fileState(id: string): FileStage | null;
  fileBytes(id: string): { loaded: number; expected: number };
  stepOf(phase: LaterPhase): StepCount;
  target(): number;
  loadedBytes(): number;
  totalBytes(): number;
  rate(now: number): number;
  eta(now: number): number;
  stalled(now: number): boolean;
}

export function createProgress(downloads: readonly Download[]): Progress {
  const files = new Map<string, FileState>(
    downloads.map((item) => [item.id, { planned: item.bytes, reported: null, loaded: 0, done: false, processed: false }]),
  );
  const known = downloads.flatMap((item) => (item.bytes === null ? [] : [item.bytes]));
  const fallback = known.length > 0 ? known.reduce((sum, bytes) => sum + bytes, 0) / known.length : UNKNOWN_FILE_BYTES;
  const phases: Record<LaterPhase, StepCount> = {
    decode: { done: 0, count: 0 },
    upload: { done: 0, count: 0 },
    compile: { done: 0, count: 0 },
    warmup: { done: 0, count: 0 },
  };
  const share = (phase: LaterPhase) => {
    const { done, count } = phases[phase];
    return count > 0 ? Math.min(1, Math.max(0, done / count)) : 0;
  };
  const samples: { at: number; bytes: number }[] = [];
  let lastByteAt: number | null = null;

  const expected = (file: FileState) => Math.max(file.loaded, file.planned ?? file.reported ?? fallback);
  const loadedBytes = () => [...files.values()].reduce((sum, file) => sum + file.loaded, 0);
  const totalBytes = () => [...files.values()].reduce((sum, file) => sum + expected(file), 0);
  const allDone = () => [...files.values()].every((file) => file.done);

  function record(now: number): void {
    samples.push({ at: now, bytes: loadedBytes() });
    while (samples.length > 2 && (samples[1]?.at ?? now) <= now - RATE_WINDOW_MS) samples.shift();
  }

  function rate(now: number): number {
    const first = samples[0];
    const last = samples.at(-1);
    if (!first || !last || last.at <= first.at) return 0;
    if (now - last.at > RATE_WINDOW_MS) return 0;
    return ((last.bytes - first.bytes) * 1000) / (last.at - first.at);
  }

  return {
    received(id, loaded, total, now) {
      const file = files.get(id);
      if (!file) return;
      if (total !== null && total > 0) file.reported = total;
      if (loaded > file.loaded) {
        file.loaded = loaded;
        lastByteAt = now;
      }
      record(now);
    },
    finished(id, now) {
      const file = files.get(id);
      if (!file) return;
      file.loaded = expected(file);
      file.done = true;
      lastByteAt = now;
      record(now);
    },
    processed(id) {
      const file = files.get(id);
      if (file) file.processed = true;
    },
    step(phase, done, count) {
      phases[phase] = { done, count };
    },
    fileState(id) {
      const file = files.get(id);
      if (!file) return null;
      if (file.processed) return 'done';
      if (file.done) return 'processing';
      return file.loaded > 0 ? 'loading' : 'queued';
    },
    fileBytes(id) {
      const file = files.get(id);
      return file ? { loaded: file.loaded, expected: expected(file) } : { loaded: 0, expected: 0 };
    },
    stepOf(phase) {
      return { ...phases[phase] };
    },
    target() {
      const total = totalBytes();
      const fetched = allDone() ? 1 : total > 0 ? loadedBytes() / total : 0;
      return (
        PHASE_WEIGHTS.fetch * fetched +
        PHASE_WEIGHTS.decode * share('decode') +
        PHASE_WEIGHTS.upload * share('upload') +
        PHASE_WEIGHTS.compile * share('compile') +
        PHASE_WEIGHTS.warmup * share('warmup')
      );
    },
    loadedBytes,
    totalBytes,
    rate,
    eta(now) {
      const speed = rate(now);
      if (speed <= 0) return Infinity;
      return Math.max(0, totalBytes() - loadedBytes()) / speed;
    },
    stalled(now) {
      if (allDone() || lastByteAt === null) return false;
      return now - lastByteAt > STALL_MS;
    },
  };
}

export function approach(shown: number, target: number, deltaSeconds: number): number {
  if (target <= shown) return shown;
  const eased = shown + (target - shown) * (1 - Math.exp(-deltaSeconds / SETTLE_SECONDS));
  const steady = stepToward(shown, target, deltaSeconds, CRAWL_SECONDS);
  return Math.min(target, Math.max(eased, steady));
}
