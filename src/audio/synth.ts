export const RATE = 44100;
export const BPM = 96;
export const KEY = 'A minor';
export const FFT_SIZE = 4096;
export const BINS = 96;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];

export interface Song {
  seed: string;
  rate: number;
  loop: number;
  left: Float32Array;
  right: Float32Array;
  frames: Float32Array;
  count: number;
  fps: number;
  envelope: Float32Array;
}

export interface Melody {
  bass: boolean[][];
  arp: number[][];
  rests: boolean[][];
  kicks: boolean[][];
}

export function seedFor(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function generator(seed: string): () => number {
  let state = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function melody(seed: string, bars = 8): Melody {
  const random = generator(seed);
  const song: Melody = { bass: [], arp: [], rests: [], kicks: [] };
  for (let bar = 0; bar < bars; bar++) {
    song.bass.push(Array.from({ length: 8 }, (_, eighth) => eighth % 4 === 3 && random() > 0.5));
    song.arp.push(Array.from({ length: 16 }, () => Math.floor(random() * 4)));
    song.rests.push(Array.from({ length: 16 }, () => random() < 0.18));
    song.kicks.push(Array.from({ length: 4 }, (_, beat) => beat % 2 === 0 || random() < 0.2));
  }
  return song;
}

export function binRanges(size: number, rate: number, bins: number): [number, number][] {
  return Array.from({ length: bins }, (_, b) => {
    const f0 = 30 * (16000 / 30) ** (b / bins);
    const f1 = 30 * (16000 / 30) ** ((b + 1) / bins);
    const k0 = Math.max(1, Math.floor((f0 * size) / rate));
    return [k0, Math.max(k0 + 1, Math.ceil((f1 * size) / rate))];
  });
}

export function spectrumLevel(power: number, size: number): number {
  return Math.max(0, Math.min(1, (10 * Math.log10(power / (size * size) + 1e-12) + 80) / 70));
}

const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);
const saw = (phase: number) => 2 * (phase - Math.floor(phase + 0.5));
const square = (phase: number) => (phase % 1 < 0.5 ? 1 : -1);

export function synthesize(seed: string, options: { bars?: number; fps?: number } = {}): Song {
  const bars = options.bars ?? 8;
  const fps = options.fps ?? 60;
  const notes = melody(seed, bars);
  const noise = generator(`${seed}:noise`);
  const loopLength = Math.round(BAR * bars * RATE);
  const length = loopLength + RATE;
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const add = (i: number, l: number, r = l) => {
    if (i >= 0 && i < length) {
      left[i] = (left[i] ?? 0) + l;
      right[i] = (right[i] ?? 0) + r;
    }
  };
  for (let bar = 0; bar < bars; bar++) {
    const chord = CHORDS[bar % 4] ?? [57, 60, 64];
    const start = Math.floor(bar * BAR * RATE);
    const span = Math.floor(BAR * RATE);
    const tones = [...chord, (chord[0] ?? 57) + 12].map(midi);
    let lowL = 0, lowR = 0;
    for (let i = 0; i < span; i++) {
      const t = i / RATE, at = bar * BAR + t;
      const env = Math.min(1, t / 0.35) * Math.min(1, (BAR - t) / 0.25);
      const cutoff = 0.035 + 0.025 * Math.sin(2 * Math.PI * (at / 6));
      let l = 0, r = 0;
      for (const f of tones) {
        l += saw(f * 0.997 * at) + saw(f * 1.004 * at);
        r += saw(f * 1.003 * at) + saw(f * 0.995 * at);
      }
      lowL += cutoff * (l - lowL);
      lowR += cutoff * (r - lowR);
      add(start + i, lowL * 0.05 * env, lowR * 0.05 * env);
    }
    const root = (chord[0] ?? 57) - 24;
    notes.bass[bar]?.forEach((octave, eighth) => {
      const at = start + Math.floor(eighth * (BEAT / 2) * RATE);
      const f = midi(octave ? root + 12 : root);
      let low = 0;
      for (let i = 0; i < Math.floor((BEAT / 2) * RATE * 0.9); i++) {
        const t = i / RATE;
        low += 0.08 * (saw(f * t) - low);
        add(at + i, low * 0.32 * Math.exp(-t * 6));
      }
    });
    notes.arp[bar]?.forEach((pick, step) => {
      if (notes.rests[bar]?.[step]) return;
      const at = start + Math.floor(step * (BEAT / 4) * RATE);
      const f = midi(([...chord, (chord[0] ?? 57) + 12][pick] ?? 57) + 12);
      for (let i = 0; i < Math.floor(0.22 * RATE); i++) {
        const t = i / RATE;
        const value = square(f * t) * 0.06 * Math.exp(-t * 14);
        add(at + i, value * 0.8, value * 0.5);
        add(at + i + Math.floor(BEAT * 0.75 * RATE), value * 0.18, value * 0.36);
      }
    });
    for (let beat = 0; beat < 4; beat++) {
      const at = start + Math.floor(beat * BEAT * RATE);
      if (notes.kicks[bar]?.[beat]) {
        let phase = 0;
        for (let i = 0; i < Math.floor(0.45 * RATE); i++) {
          const t = i / RATE;
          phase += (45 + 95 * Math.exp(-t * 28)) / RATE;
          add(at + i, Math.sin(2 * Math.PI * phase) * 0.9 * Math.exp(-t * 7));
        }
      }
      if (beat % 2 === 1) {
        let band = 0, prev = 0;
        for (let i = 0; i < Math.floor(0.25 * RATE); i++) {
          const t = i / RATE, white = noise() * 2 - 1;
          band = 0.6 * band + 0.4 * (white - prev);
          prev = white;
          add(at + i, (band * 0.35 + Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 30) * 0.25) * Math.exp(-t * 16));
        }
      }
      for (const half of [0, 0.5]) {
        const hat = at + Math.floor(half * BEAT * RATE);
        const accent = half === 0.5 ? 1 : 0.55;
        let prev = 0;
        for (let i = 0; i < Math.floor(0.05 * RATE); i++) {
          const white = noise() * 2 - 1, high = white - prev;
          prev = white;
          const e = Math.exp(-(i / RATE) * 70);
          add(hat + i, high * 0.06 * accent * e, high * 0.07 * accent * e);
        }
      }
    }
  }
  const L = new Float32Array(loopLength), R = new Float32Array(loopLength);
  for (let i = 0; i < length; i++) {
    L[i % loopLength] = (L[i % loopLength] ?? 0) + (left[i] ?? 0);
    R[i % loopLength] = (R[i % loopLength] ?? 0) + (right[i] ?? 0);
  }
  let peak = 1e-9;
  for (let i = 0; i < loopLength; i++) {
    L[i] = Math.tanh((L[i] ?? 0) * 1.2);
    R[i] = Math.tanh((R[i] ?? 0) * 1.2);
    peak = Math.max(peak, Math.abs(L[i] ?? 0), Math.abs(R[i] ?? 0));
  }
  const gain = 0.89 / peak;
  for (let i = 0; i < loopLength; i++) {
    L[i] = (L[i] ?? 0) * gain;
    R[i] = (R[i] ?? 0) * gain;
  }
  const count = Math.round((loopLength / RATE) * fps);
  const N = FFT_SIZE;
  const cos = new Float64Array(N / 2), sin = new Float64Array(N / 2), hann = new Float64Array(N);
  for (let k = 0; k < N / 2; k++) {
    cos[k] = Math.cos((-2 * Math.PI * k) / N);
    sin[k] = Math.sin((-2 * Math.PI * k) / N);
  }
  for (let i = 0; i < N; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const ranges = binRanges(N, RATE, BINS);
  const re = new Float64Array(N), im = new Float64Array(N), raw = new Float32Array(count * BINS);
  for (let frame = 0; frame < count; frame++) {
    const at = Math.floor((frame / fps) * RATE) - N / 2;
    for (let i = 0; i < N; i++) {
      const j = (((at + i) % loopLength) + loopLength) % loopLength;
      re[i] = (((L[j] ?? 0) + (R[j] ?? 0)) / 2) * (hann[i] ?? 0);
      im[i] = 0;
    }
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const x = re[i] ?? 0, y = im[i] ?? 0;
        re[i] = re[j] ?? 0;
        im[i] = im[j] ?? 0;
        re[j] = x;
        im[j] = y;
      }
    }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, stride = N / size;
      for (let i = 0; i < N; i += size) {
        for (let k = 0; k < half; k++) {
          const wr = cos[k * stride] ?? 0, wi = sin[k * stride] ?? 0, a = i + k, b = a + half;
          const xr = (re[b] ?? 0) * wr - (im[b] ?? 0) * wi, xi = (re[b] ?? 0) * wi + (im[b] ?? 0) * wr;
          re[b] = (re[a] ?? 0) - xr;
          im[b] = (im[a] ?? 0) - xi;
          re[a] = (re[a] ?? 0) + xr;
          im[a] = (im[a] ?? 0) + xi;
        }
      }
    }
    for (let b = 0; b < BINS; b++) {
      const [k0, k1] = ranges[b] ?? [1, 2];
      let power = 0;
      for (let k = k0; k < k1; k++) power = Math.max(power, (re[k] ?? 0) ** 2 + (im[k] ?? 0) ** 2);
      raw[frame * BINS + b] = spectrumLevel(power, N);
    }
  }
  const frames = new Float32Array(count * BINS), level = new Float32Array(BINS);
  for (let pass = 0; pass < 2; pass++) {
    for (let frame = 0; frame < count; frame++) {
      for (let b = 0; b < BINS; b++) {
        const v = raw[frame * BINS + b] ?? 0, was = level[b] ?? 0;
        level[b] = v > was ? was * 0.35 + v * 0.65 : was * 0.84 + v * 0.16;
        if (pass) frames[frame * BINS + b] = level[b] ?? 0;
      }
    }
  }
  const segments = 96, seg = Math.floor(loopLength / segments), envelope = new Float32Array(segments);
  for (let s = 0; s < segments; s++) {
    let sum = 0;
    for (let i = s * seg; i < (s + 1) * seg; i++) sum += (L[i] ?? 0) ** 2;
    envelope[s] = Math.sqrt(sum / seg);
  }
  return { seed, rate: RATE, loop: loopLength / RATE, left: L, right: R, frames, count, fps, envelope };
}
