import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createRadio } from './radio.ts';
import { synthesize } from './synth.ts';

function fakeAudio() {
  const made: string[] = [];
  const param = { value: 0, setTargetAtTime: () => undefined };
  const context = {
    currentTime: 0,
    destination: {},
    createBuffer: (channels: number, length: number) => (made.push(`buffer ${channels}x${length}`), { copyToChannel: () => undefined }),
    createBufferSource: () => ({ buffer: null, loop: false, connect: (node: unknown) => node, start: (_when: number, offset: number) => made.push(`start ${offset.toFixed(2)}`) }),
    createGain: () => ({ gain: param, connect: (node: unknown) => node }),
    resume: async () => undefined,
    suspend: async () => undefined,
    close: async () => undefined,
  };
  return { made, context: context as unknown as AudioContext };
}

function memory(seed: Record<string, string> = {}) {
  const values = new Map(Object.entries(seed));
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
}

const tiny = (seed: string) => Promise.resolve(synthesize(seed, { bars: 1, fps: 10 }));

test('never creates an AudioContext before the visitor asks for sound', async () => {
  let created = 0;
  const audio = fakeAudio();
  const radio = createRadio({ storage: memory(), seed: 'x', render: tiny, audio: () => (created++, audio.context) });
  await radio.ready;
  const spectrum = new Float32Array(96);
  radio.spectrum(1.2, spectrum);
  assert.equal(created, 0);
  assert.equal(radio.playing, false);
  await radio.toggle(1.2);
  assert.equal(created, 1);
  assert.equal(radio.playing, true);
  assert.deepEqual(audio.made, ['buffer 2x' + synthesize('x', { bars: 1, fps: 10 }).left.length, 'start 1.20']);
});

test('remembers the choice, and survives storage that throws', async () => {
  const storage = memory();
  const radio = createRadio({ storage, seed: 'x', render: tiny, audio: () => fakeAudio().context });
  await radio.ready;
  await radio.toggle(0);
  assert.equal(storage.values.get('baodhg.radio'), 'on');
  await radio.toggle(0);
  assert.equal(storage.values.get('baodhg.radio'), 'off');
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  const quiet = createRadio({ storage: broken, seed: 'x', render: tiny, audio: () => fakeAudio().context });
  await quiet.ready;
  assert.equal(quiet.wanted, false);
  await quiet.toggle(0);
  assert.equal(quiet.playing, true);
});

test('keeps the picture in time with the song while muted', async () => {
  const radio = createRadio({ storage: memory(), seed: 'x', render: tiny });
  await radio.ready;
  assert.ok(Math.abs(radio.songTime(3.7) - 1.2) < 1e-9);
});
