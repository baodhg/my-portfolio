import type { Object3D } from 'three';

import type { Place } from '../library/mascot.ts';
import { liveScreen } from './liveScreen.ts';
import { SESSIONS, createTranscript } from './transcript.ts';
import type { Session, Tone } from './transcript.ts';

export interface Terminal {
  hold(label: string | null): void;
  update(deltaSeconds: number): void;
  learn(session: Session): void;
  replay(session: Session): void;
  prompts: string[];
  place: Place;
}

const SCREEN_MATERIAL = 'screen_tall';
const WIDTH = 720;
const HEIGHT = 1216;
const DENSITY = 1.5;
const FONT = '"Cascadia Mono", Consolas, "Courier New", monospace';
const BACKGROUND = '#0a0d12';
const PANEL = '#161b22';
const BORDER = '#30363d';
const MUTED = '#6e7681';
const TEXT = '#c9d1d9';
const WHITE = '#ffffff';
const CLAY = '#d97757';
const GREEN = '#7ee787';
const FIRST_LINE = 196;
const LINE_HEIGHT = 27;
const INPUT_TOP = 1096;
const VISIBLE_LINES = Math.floor((INPUT_TOP - 20 - FIRST_LINE) / LINE_HEIGHT);
const BLINK_SECONDS = 0.53;
const TONE_COLOR: Record<Tone, string> = { prompt: WHITE, tool: WHITE, result: MUTED, say: TEXT };

export function createTerminal(room: Object3D): Terminal | null {
  const screen = liveScreen(room, SCREEN_MATERIAL, WIDTH, HEIGHT, DENSITY);
  if (!screen) return null;
  const { context, centre, present } = screen;
  const sessions = [...SESSIONS];
  const prompts = sessions.map((session) => session.prompt);
  const transcript = createTranscript(sessions, VISIBLE_LINES);
  let drawn = -1;
  let cursor = true;
  let blink = 0;

  function box(x: number, y: number, w: number, h: number, radius: number, fill: string | null, stroke: string | null): void {
    if (!context) return;
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    if (fill) {
      context.fillStyle = fill;
      context.fill();
    }
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = 2;
      context.stroke();
    }
  }

  function write(text: string, x: number, y: number, color: string, size = 18, weight = ''): void {
    if (!context) return;
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.fillText(text, x, y);
  }

  function draw(): void {
    if (!context) return;
    context.textBaseline = 'top';
    context.fillStyle = BACKGROUND;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = PANEL;
    context.fillRect(0, 0, WIDTH, 40);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((color, index) => box(16 + index * 22, 13, 14, 14, 7, color, null));
    write('claude - my-portfolio', WIDTH / 2 - 96, 11, MUTED, 15);
    box(24, 62, WIDTH - 48, 96, 10, null, CLAY);
    write('*', 46, 80, CLAY, 26, 'bold');
    write('Claude Code', 76, 82, WHITE, 20, 'bold');
    write('~/my-portfolio  -  main', 46, 118, MUTED, 16);
    transcript.lines().forEach((line, index) => {
      const y = FIRST_LINE + index * LINE_HEIGHT;
      if (line.tone === 'prompt') {
        write('>', 28, y, MUTED);
        write(line.text, 52, y, TONE_COLOR.prompt, 18, 'bold');
      } else if (line.tone === 'tool') {
        box(30, y + 5, 10, 10, 5, GREEN, null);
        write(line.text, 52, y, TONE_COLOR.tool);
      } else if (line.tone === 'result') {
        write('L', 56, y - 2, MUTED, 15);
        write(line.text, 78, y, TONE_COLOR.result);
      } else {
        write(line.text, 52, y, TONE_COLOR.say);
      }
    });
    box(24, INPUT_TOP, WIDTH - 48, 58, 10, null, BORDER);
    write('>', 44, INPUT_TOP + 19, MUTED);
    const typed = transcript.input();
    write(typed, 68, INPUT_TOP + 19, WHITE);
    context.font = ` 18px ${FONT}`;
    if (cursor) {
      context.fillStyle = TEXT;
      context.fillRect(70 + context.measureText(typed).width, INPUT_TOP + 17, 10, 22);
    }
    write('? for shortcuts', 30, INPUT_TOP + 74, MUTED, 15);
    present();
  }

  draw();
  return {
    place: { x: centre.x, z: centre.z },
    hold: (label) => transcript.hold(label),
    prompts,
    learn(session) {
      const known = sessions.findIndex((entry) => entry.prompt === session.prompt);
      if (known >= 0) sessions[known] = session;
      else {
        sessions.push(session);
        prompts.push(session.prompt);
      }
    },
    replay(session) {
      transcript.replay(session);
      drawn = transcript.version();
      draw();
    },
    update(deltaSeconds) {
      transcript.tick(deltaSeconds);
      blink += deltaSeconds;
      let stale = transcript.version() !== drawn;
      if (blink >= BLINK_SECONDS) {
        blink = 0;
        cursor = !cursor;
        stale = true;
      }
      if (stale) {
        drawn = transcript.version();
        draw();
      }
    },
  };
}
