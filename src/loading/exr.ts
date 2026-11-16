import { type DataTexture, FileLoader } from 'three';

import { type DecodedExr, decodeExr, textureFromDecoded } from './exrDecode.ts';

export interface ExrEvents {
  bytes?: (loaded: number, total: number | null) => void;
  decoding?: () => void;
}

export interface ExrPool {
  load(url: string, events?: ExrEvents, maxSize?: number): Promise<DataTexture>;
  dispose(): void;
}

type DecodeReply = { id: number; decoded: DecodedExr } | { id: number; error: string };

interface Pending {
  resolve: (decoded: DecodedExr) => void;
  reject: (error: Error) => void;
}

interface Lane {
  worker: Worker;
  pending: Map<number, Pending>;
}

function poolSize(): number {
  const cores = typeof navigator === 'undefined' ? 2 : navigator.hardwareConcurrency || 2;
  return Math.max(1, Math.min(4, cores - 1));
}

function fetchBuffer(url: string, events: ExrEvents): Promise<ArrayBuffer> {
  const loader = new FileLoader().setResponseType('arraybuffer');
  return loader.loadAsync(url, (event) => {
    events.bytes?.(event.loaded, event.lengthComputable && event.total > 0 ? event.total : null);
  }) as Promise<ArrayBuffer>;
}

function openLane(onBroken: (lane: Lane, reason: Error) => void): Lane | null {
  let worker: Worker;
  try {
    worker = new Worker(new URL('./exrWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
  const lane: Lane = { worker, pending: new Map() };
  worker.addEventListener('message', (event: MessageEvent<DecodeReply>) => {
    const reply = event.data;
    const waiting = lane.pending.get(reply.id);
    if (!waiting) return;
    lane.pending.delete(reply.id);
    if ('error' in reply) waiting.reject(new Error(reply.error));
    else waiting.resolve(reply.decoded);
  });
  worker.addEventListener('error', (event) => {
    event.preventDefault();
    onBroken(lane, new Error(event.message || 'The EXR worker stopped'));
  });
  return lane;
}

export function createExrPool(size = poolSize()): ExrPool {
  const lanes: Lane[] = [];
  let workersBroken = false;
  let disposed = false;
  let nextId = 0;

  const breakLane = (lane: Lane, reason: Error) => {
    workersBroken = true;
    for (const waiting of lane.pending.values()) waiting.reject(reason);
    lane.pending.clear();
    lane.worker.terminate();
    lanes.splice(lanes.indexOf(lane), 1);
  };

  function freeLane(): Lane | null {
    if (workersBroken) return null;
    if (lanes.length < size) {
      const lane = openLane(breakLane);
      if (!lane) {
        workersBroken = true;
        return null;
      }
      lanes.push(lane);
      return lane;
    }
    return lanes.reduce((best, lane) => (lane.pending.size < best.pending.size ? lane : best));
  }

  function decodeInWorker(lane: Lane, buffer: ArrayBuffer, maxSize: number): Promise<DecodedExr> {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      lane.pending.set(id, { resolve, reject });
      lane.worker.postMessage({ id, buffer, maxSize }, [buffer]);
    });
  }

  async function decodeOnMainThread(url: string, events: ExrEvents, maxSize: number): Promise<DataTexture> {
    const buffer = await fetchBuffer(url, events);
    events.decoding?.();
    return textureFromDecoded(decodeExr(buffer, maxSize));
  }

  return {
    async load(url, events = {}, maxSize = Number.POSITIVE_INFINITY) {
      const buffer = await fetchBuffer(url, events);
      if (disposed) throw new Error('The lightmap decoder was closed');
      events.decoding?.();
      const lane = freeLane();
      if (!lane) return textureFromDecoded(decodeExr(buffer, maxSize));
      try {
        return textureFromDecoded(await decodeInWorker(lane, buffer, maxSize));
      } catch (error) {
        if (!workersBroken) throw error;
        return decodeOnMainThread(url, events, maxSize);
      }
    },
    dispose() {
      disposed = true;
      const closed = new Error('The lightmap decoder was closed');
      for (const lane of lanes) {
        for (const waiting of lane.pending.values()) waiting.reject(closed);
        lane.pending.clear();
        lane.worker.terminate();
      }
      lanes.length = 0;
    },
  };
}
