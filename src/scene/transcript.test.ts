import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SESSIONS, createTranscript, responseSeconds } from './transcript.ts';
import type { Transcript } from './transcript.ts';

function type(transcript: Transcript, text: string): void {
  for (const char of text) {
    transcript.hold(char === ' ' ? 'space' : char);
    transcript.hold(null);
  }
}

test('every prompt can be typed one unshifted key at a time', () => {
  for (const session of SESSIONS) assert.match(session.prompt, /^[a-z0-9 \-=[\];',./]+$/);
});

test('typed keys fill the input and enter starts the matching session', () => {
  const session = SESSIONS[0];
  assert.ok(session);
  const transcript = createTranscript(SESSIONS, 40);
  type(transcript, session.prompt);
  assert.equal(transcript.input(), session.prompt);
  transcript.hold('enter');
  transcript.hold(null);
  assert.equal(transcript.input(), '');
  assert.deepEqual(transcript.lines(), [{ tone: 'prompt', text: session.prompt }]);
  for (let elapsed = 0; elapsed < responseSeconds(SESSIONS) + 0.1; elapsed += 1 / 60) transcript.tick(1 / 60);
  assert.deepEqual(transcript.lines().slice(1).map((line) => line.text), session.steps.map((step) => step.text));
});

test('holding backspace clears a half typed line', () => {
  const transcript = createTranscript(SESSIONS, 40);
  type(transcript, 'fix the fai');
  transcript.hold('back');
  assert.equal(transcript.input(), 'fix the fa');
  for (let elapsed = 0; elapsed < 1; elapsed += 1 / 60) transcript.tick(1 / 60);
  assert.equal(transcript.input(), '');
});

test('the transcript keeps only the newest lines', () => {
  const transcript = createTranscript(SESSIONS, 3);
  type(transcript, 'commit this with a clear message');
  transcript.hold('enter');
  for (let elapsed = 0; elapsed < 6; elapsed += 1 / 60) transcript.tick(1 / 60);
  assert.equal(transcript.lines().length, 3);
  assert.equal(transcript.lines().at(-1)?.text, 'Committed on main.');
});
