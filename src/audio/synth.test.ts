import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BINS, FFT_SIZE, binRanges, melody, seedFor, spectrumLevel, synthesize } from './synth.ts';

test('the same seed always plays the same notes, another day plays different ones', () => {
  assert.deepEqual(melody('2026-11-23'), melody('2026-11-23'));
  assert.notDeepEqual(melody('2026-11-23'), melody('2026-11-24'));
  assert.equal(seedFor(new Date(2026, 10, 23, 23, 59)), '2026-11-23');
});

test('maps FFT bins onto a log frequency scale from 30 Hz to 16 kHz', () => {
  const ranges = binRanges(FFT_SIZE, 44100, BINS);
  assert.equal(ranges.length, BINS);
  const hz = (bin: number) => (bin * 44100) / FFT_SIZE;
  assert.ok(Math.abs(hz(ranges[0]![0]) - 30) < 11);
  assert.ok(Math.abs(hz(ranges[BINS - 1]![1]) - 16000) < 11);
  for (let i = 1; i < BINS; i++) assert.ok(ranges[i]![0] >= ranges[i - 1]![0] && ranges[i]![1] > ranges[i]![0]);
  const width = (i: number) => hz(ranges[i]![1]) - hz(ranges[i]![0]);
  assert.ok(width(BINS - 1) > 20 * width(10));
});

test('turns power into a 0..1 level over an 80 dB window', () => {
  assert.equal(spectrumLevel(0, FFT_SIZE), 0);
  assert.equal(spectrumLevel((FFT_SIZE * FFT_SIZE) * 10, FFT_SIZE), 1);
  assert.ok(Math.abs(spectrumLevel(FFT_SIZE * FFT_SIZE * 1e-4, FFT_SIZE) - 40 / 70) < 1e-9);
});

test('renders a seamless loop with a smoothed spectrum for every frame', () => {
  const song = synthesize('2026-11-23', { bars: 1, fps: 10 });
  assert.equal(song.left.length, song.right.length);
  assert.ok(Math.abs(song.loop - 2.5) < 1e-9);
  assert.equal(song.frames.length, song.count * BINS);
  assert.ok(Math.max(...song.left.map(Math.abs)) <= 0.9);
  assert.ok(song.frames.some((value) => value > 0.3));
  assert.equal(song.envelope.length, 96);
});
