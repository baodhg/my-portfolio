import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GIT_LINE_LIMIT, SESSIONS, createTranscript, gitLogSession, responseSeconds } from './transcript.ts';
import type { Session, Transcript } from './transcript.ts';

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

test('a git log session shows real commit shas and titles, clipped to the screen', () => {
  const now = new Date('2026-11-23T12:00:00Z');
  const session = gitLogSession([
    { sha: '7a4bc8a', repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', at: '2026-11-21T13:27:35.000Z', message: 'fix(core): look up past history before saving the record and keep it' },
    { sha: '37c0243', repo: 'Qu-n-ly-Phong-Kham-LongT/Web_BE', at: '2026-11-21T13:20:27.000Z', message: 'feat(core): carry past medical history into new records' },
  ], now);
  assert.ok(session);
  assert.match(session.prompt, /^[a-z0-9 \-=[\];',./]+$/);
  assert.deepEqual(session.steps.map((step) => step.tone), ['tool', 'result', 'result', 'say']);
  assert.equal(session.steps[0]?.text, 'Bash(git log --oneline -6)');
  assert.equal(session.steps[1]?.text, '7a4bc8a fix(core): look up past history before saving…');
  assert.ok((session.steps[1]?.text.length ?? 0) <= GIT_LINE_LIMIT);
  assert.equal(session.steps[3]?.text, 'Last push 2d ago to Web_BE.');
  assert.ok(session.steps.reduce((total, step) => total + step.after, 0) <= responseSeconds(SESSIONS));
});

test('no public commits keeps the old script untouched', () => {
  assert.equal(gitLogSession([], new Date()), null);
});

test('a learned session can be typed and runs like the built-in ones', () => {
  const session = gitLogSession([{ sha: 'abc1234', repo: 'a/b', at: '2026-11-23T11:00:00Z', message: 'fix: x' }], new Date('2026-11-23T12:00:00Z'));
  assert.ok(session);
  const sessions = [...SESSIONS];
  const transcript = createTranscript(sessions, 40);
  sessions.push(session);
  type(transcript, session.prompt);
  transcript.hold('enter');
  transcript.hold(null);
  for (let elapsed = 0; elapsed < 5; elapsed += 1 / 60) transcript.tick(1 / 60);
  assert.deepEqual(transcript.lines().map((line) => line.text), [session.prompt, ...session.steps.map((step) => step.text)]);
});

test('replaying a session shows its prompt and every answer at once, newest lines kept', () => {
  const session: Session = {
    prompt: 'show me the log',
    steps: [
      { tone: 'tool', text: 'Bash(git log)', after: 0.6 },
      { tone: 'result', text: 'a1b2c3 first', after: 0.7 },
      { tone: 'result', text: 'd4e5f6 second', after: 0.25 },
    ],
  };
  const transcript = createTranscript([session], 3);
  const before = transcript.version();
  transcript.replay(session);
  assert.ok(transcript.version() > before);
  assert.deepEqual(transcript.lines(), [
    { tone: 'tool', text: 'Bash(git log)' },
    { tone: 'result', text: 'a1b2c3 first' },
    { tone: 'result', text: 'd4e5f6 second' },
  ]);
  transcript.tick(5);
  assert.equal(transcript.lines().length, 3);
});
