import type { GithubCommit } from '../github/summary.ts';
import { ago } from './github/charts.ts';

export type Tone = 'prompt' | 'tool' | 'result' | 'say';

export interface Line {
  tone: Tone;
  text: string;
}

export interface Step extends Line {
  after: number;
}

export interface Session {
  prompt: string;
  steps: Step[];
}

export interface Transcript {
  hold(label: string | null): void;
  tick(deltaSeconds: number): void;
  replay(session: Session): void;
  lines(): readonly Line[];
  input(): string;
  version(): number;
}

const REPEAT_DELAY = 0.35;
const REPEAT_EVERY = 0.04;
const INPUT_LIMIT = 44;
const UNKNOWN: Step[] = [{ tone: 'say', text: 'I did not catch that. Try again.', after: 0.6 }];

export const SESSIONS: Session[] = [
  {
    prompt: 'fix the failing jump test',
    steps: [
      { tone: 'tool', text: 'Read(src/library/mascot.test.ts)', after: 0.6 },
      { tone: 'tool', text: 'Bash(npm test)', after: 0.7 },
      { tone: 'result', text: '1 failing: clipped the mug mid jump', after: 0.9 },
      { tone: 'tool', text: 'Update(src/library/mascot.ts)', after: 0.9 },
      { tone: 'result', text: 'arc clears every obstacle  +14 -5', after: 0.5 },
      { tone: 'tool', text: 'Bash(npm test)', after: 0.8 },
      { tone: 'result', text: '11 passing', after: 0.9 },
      { tone: 'say', text: 'Fixed. The jump takes off earlier and', after: 0.5 },
      { tone: 'say', text: 'follows gravity all the way down.', after: 0.1 },
    ],
  },
  {
    prompt: 'why is the night scene so bright',
    steps: [
      { tone: 'tool', text: 'Search(emissiveIntensity)', after: 0.6 },
      { tone: 'result', text: '6 matches in 3 files', after: 0.6 },
      { tone: 'tool', text: 'Read(src/scene/stage.ts)', after: 0.7 },
      { tone: 'tool', text: 'Update(src/scene/stage.ts)', after: 1.0 },
      { tone: 'result', text: 'cap led emission at 2.5  +2 -1', after: 0.5 },
      { tone: 'tool', text: 'Bash(npm run build)', after: 0.8 },
      { tone: 'result', text: 'built in 227ms', after: 0.9 },
      { tone: 'say', text: 'The leds were stacking with the bloom.', after: 0.5 },
      { tone: 'say', text: 'Capped them, night reads clean now.', after: 0.1 },
    ],
  },
  {
    prompt: 'make the keys sink when i land on them',
    steps: [
      { tone: 'tool', text: 'Read(src/library/rig.ts)', after: 0.6 },
      { tone: 'tool', text: 'Update(src/library/rig.ts)', after: 1.1 },
      { tone: 'result', text: 'press depth eases down in 40 ms  +18 -3', after: 0.5 },
      { tone: 'tool', text: 'Bash(npm run typecheck)', after: 0.8 },
      { tone: 'result', text: 'no errors', after: 1.0 },
      { tone: 'say', text: 'Done. Every key you hop on now', after: 0.5 },
      { tone: 'say', text: 'travels 2.4 mm and springs back.', after: 0.1 },
    ],
  },
  {
    prompt: 'commit this with a clear message',
    steps: [
      { tone: 'tool', text: 'Bash(git status)', after: 0.6 },
      { tone: 'result', text: '3 files changed', after: 0.6 },
      { tone: 'tool', text: 'Bash(git add src)', after: 0.7 },
      { tone: 'tool', text: "Bash(git commit -m 'feat: hop the keys')", after: 0.9 },
      { tone: 'result', text: 'main  3 files changed, 96 insertions', after: 0.8 },
      { tone: 'say', text: 'Committed on main.', after: 0.5 },
    ],
  },
];

export const GIT_LOG_PROMPT = 'show my latest commits';
export const GIT_LINE_LIMIT = 56;
const GIT_LOG_COUNT = 6;

function clip(line: string, limit: number): string {
  if (line.length <= limit) return line;
  const cut = line.slice(0, limit - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function gitLogSession(commits: readonly GithubCommit[], now: Date): Session | null {
  const latest = commits.slice(0, GIT_LOG_COUNT);
  const newest = latest[0];
  if (!newest) return null;
  const repo = newest.repo.split('/').pop() ?? newest.repo;
  return {
    prompt: GIT_LOG_PROMPT,
    steps: [
      { tone: 'tool', text: `Bash(git log --oneline -${GIT_LOG_COUNT})`, after: 0.6 },
      ...latest.map((commit, index) => ({ tone: 'result' as const, text: clip(`${commit.sha} ${commit.message}`, GIT_LINE_LIMIT), after: index === 0 ? 0.7 : 0.25 })),
      { tone: 'say', text: clip(`Last push ${ago(newest.at, now)} to ${repo}.`, GIT_LINE_LIMIT), after: 0.6 },
    ],
  };
}

export function responseSeconds(sessions: Session[]): number {
  return Math.max(...sessions.map((session) => session.steps.reduce((total, step) => total + step.after, 0)));
}

export function createTranscript(sessions: Session[], limit: number): Transcript {
  let lines: Line[] = [];
  let input = '';
  let pending: Step[] = [];
  let wait = 0;
  let held: string | null = null;
  let repeat = 0;
  let version = 0;

  function show(line: Line): void {
    lines.push({ tone: line.tone, text: line.text });
    if (lines.length > limit) lines = lines.slice(lines.length - limit);
    version += 1;
  }

  function submit(): void {
    const session = sessions.find((entry) => entry.prompt === input.trim());
    show({ tone: 'prompt', text: input });
    pending = [...(session?.steps ?? UNKNOWN)];
    wait = pending[0]?.after ?? 0;
    input = '';
  }

  function strike(label: string): void {
    if (label === 'enter') {
      if (input.trim().length > 0) submit();
    } else if (label === 'back') {
      input = input.slice(0, -1);
    } else if (label === 'space') {
      input += ' ';
    } else if (label.length === 1) {
      input += label;
    } else {
      return;
    }
    input = input.slice(0, INPUT_LIMIT);
    version += 1;
  }

  return {
    hold(label) {
      if (label === held) return;
      held = label;
      if (label === null) return;
      strike(label);
      repeat = REPEAT_DELAY;
    },
    tick(deltaSeconds) {
      if (held === 'back') {
        repeat -= deltaSeconds;
        while (repeat <= 0) {
          strike('back');
          repeat += REPEAT_EVERY;
        }
      }
      if (pending.length === 0) return;
      wait -= deltaSeconds;
      while (wait <= 0) {
        const step = pending.shift();
        if (!step) break;
        show(step);
        const next = pending[0];
        if (!next) break;
        wait += next.after;
      }
    },
    replay(session) {
      pending = [];
      show({ tone: 'prompt', text: session.prompt });
      for (const step of session.steps) show(step);
    },
    lines: () => lines,
    input: () => input,
    version: () => version,
  };
}
