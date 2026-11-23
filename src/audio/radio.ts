import { BINS, seedFor, synthesize, type Song } from './synth.ts';

const PREFERENCE_KEY = 'baodhg.radio';
const VOLUME = 0.85;

export interface Radio {
  readonly ready: Promise<void>;
  readonly song: Song | null;
  readonly playing: boolean;
  readonly wanted: boolean;
  spectrum(seconds: number, out: Float32Array): void;
  songTime(seconds: number): number;
  toggle(seconds: number): Promise<void>;
  suspend(hidden: boolean): void;
  onChange(listener: () => void): void;
}

type Preferences = Pick<Storage, 'getItem' | 'setItem'> | null;

function readWanted(storage: Preferences): boolean {
  try {
    return storage?.getItem(PREFERENCE_KEY) === 'on';
  } catch {
    return false;
  }
}

function writeWanted(storage: Preferences, on: boolean): void {
  try {
    storage?.setItem(PREFERENCE_KEY, on ? 'on' : 'off');
  } catch {
    return;
  }
}

function render(seed: string): Promise<Song> {
  return new Promise((resolve) => {
    try {
      const worker = new Worker(new URL('./radioWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<Song>) => {
        resolve(event.data);
        worker.terminate();
      };
      worker.onerror = (event) => {
        console.warn(`Radio worker failed, rendering on the main thread: ${event.message}`);
        worker.terminate();
        resolve(synthesize(seed));
      };
      worker.postMessage(seed);
    } catch (error) {
      console.warn(`Radio worker unavailable, rendering on the main thread: ${error instanceof Error ? error.message : String(error)}`);
      resolve(synthesize(seed));
    }
  });
}

export function createRadio(options: { storage?: Preferences; seed?: string; audio?: () => AudioContext; render?: (seed: string) => Promise<Song> } = {}): Radio {
  const storage = options.storage ?? (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  let song: Song | null = null;
  let wanted = readWanted(storage);
  let output: { context: AudioContext; source: AudioBufferSourceNode; gain: GainNode; startAt: number } | null = null;
  let clockOffset = 0;
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const ready = (options.render ?? render)(options.seed ?? seedFor(new Date())).then((rendered) => {
    song = rendered;
  });

  const songTime = (seconds: number): number => {
    if (!song) return 0;
    if (output) return ((output.context.currentTime - output.startAt) % song.loop + song.loop) % song.loop;
    return ((seconds + clockOffset) % song.loop + song.loop) % song.loop;
  };

  return {
    ready,
    get song() {
      return song;
    },
    get playing() {
      return output !== null;
    },
    get wanted() {
      return wanted;
    },
    songTime,
    spectrum(seconds, out) {
      if (!song) return out.fill(0) && undefined;
      const position = songTime(seconds) * song.fps;
      const at = Math.floor(position) % song.count;
      const next = (at + 1) % song.count;
      const f = position - Math.floor(position);
      for (let b = 0; b < BINS; b++) out[b] = (song.frames[at * BINS + b] ?? 0) * (1 - f) + (song.frames[next * BINS + b] ?? 0) * f;
    },
    async toggle(seconds) {
      if (output) {
        const position = songTime(seconds);
        const stopping = output;
        output = null;
        clockOffset = position - seconds;
        stopping.gain.gain.setTargetAtTime(0, stopping.context.currentTime, 0.05);
        setTimeout(() => void stopping.context.close(), 300);
        wanted = false;
        writeWanted(storage, false);
        changed();
        return;
      }
      const context = options.audio ? options.audio() : new AudioContext();
      const resumed = context.resume();
      await ready;
      if (!song) return;
      const position = songTime(seconds);
      const buffer = context.createBuffer(2, song.left.length, song.rate);
      buffer.copyToChannel(song.left as Float32Array<ArrayBuffer>, 0);
      buffer.copyToChannel(song.right as Float32Array<ArrayBuffer>, 1);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(VOLUME, context.currentTime, 0.12);
      source.connect(gain).connect(context.destination);
      source.start(0, position);
      output = { context, source, gain, startAt: context.currentTime - position };
      wanted = true;
      writeWanted(storage, true);
      await resumed;
      changed();
    },
    onChange(listener) {
      listeners.add(listener);
    },
    suspend(hidden) {
      if (!output) return;
      void (hidden ? output.context.suspend() : output.context.resume());
    },
  };
}
