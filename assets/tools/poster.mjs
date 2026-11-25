import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const WIDTH = 1600;
const HEIGHT = 900;
const TINY_SCALE = 0.04;
const SETTLE_MS = 2500;
const READY_TIMEOUT_MS = 180_000;
const HIDE_UI = '#mode-toggle,#sound-toggle,#readout,#notice,#loader{display:none!important}';
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

export function posterFiles(mode) {
  return { sharp: `poster-${mode}.webp`, tiny: `poster-${mode}-tiny.webp` };
}

export function findChrome() {
  const found = CHROME_CANDIDATES.find((path) => path && existsSync(path));
  if (!found) throw new Error('Chrome was not found. Set CHROME_PATH.');
  return found;
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function waitFor(check, timeoutMs, what) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await check()) return;
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

export async function startViteServer(port) {
  const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', '--port', String(port), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  const url = `http://localhost:${port}`;
  await waitFor(async () => (await fetch(url).catch(() => null))?.ok === true, 60_000, 'the dev server');
  return { url, stop: () => server.kill() };
}

export async function openDevtools(chromePath, port, profile, extraArgs = []) {
  const chrome = spawn(
    chromePath,
    ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--ignore-gpu-blocklist', '--hide-scrollbars', `--window-size=${WIDTH},${HEIGHT}`, ...extraArgs, 'about:blank'],
    { stdio: 'ignore' },
  );
  let socketUrl = '';
  await waitFor(
    async () => {
      const targets = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json()).catch(() => []);
      socketUrl = targets.find((target) => target.type === 'page')?.webSocketDebuggerUrl ?? '';
      return socketUrl !== '';
    },
    20_000,
    'Chrome',
  );
  const socket = new WebSocket(socketUrl);
  await new Promise((done) => socket.addEventListener('open', done, { once: true }));
  let sequence = 0;
  const waiting = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && waiting.has(message.id)) {
      waiting.get(message.id)(message);
      waiting.delete(message.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      const id = ++sequence;
      waiting.set(id, (message) => (message.error ? fail(new Error(`${method}: ${message.error.message}`)) : done(message.result)));
      socket.send(JSON.stringify({ id, method, params }));
    });
  return {
    send,
    close() {
      socket.close();
      return new Promise((done) => {
        chrome.once('exit', done);
        chrome.kill();
      });
    },
  };
}

async function capture(send, base, mode, outDir) {
  await send('Page.navigate', { url: `${base}/?mode=${mode}&hold` });
  await waitFor(
    async () => {
      const { result } = await send('Runtime.evaluate', { expression: "document.documentElement.dataset.stage === 'entered'", returnByValue: true });
      return result.value === true;
    },
    READY_TIMEOUT_MS,
    `the ${mode} room`,
  );
  await send('Runtime.evaluate', { expression: `document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(HIDE_UI)} }))` });
  await sleep(SETTLE_MS);
  const files = posterFiles(mode);
  const sharp = await send('Page.captureScreenshot', { format: 'webp', quality: 82 });
  writeFileSync(join(outDir, files.sharp), Buffer.from(sharp.data, 'base64'));
  const tiny = await send('Page.captureScreenshot', {
    format: 'webp',
    quality: 70,
    clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: TINY_SCALE },
  });
  writeFileSync(join(outDir, files.tiny), Buffer.from(tiny.data, 'base64'));
  return files;
}

export async function makePosters({ base, outDir = join(ROOT, 'public', 'scene') } = {}) {
  mkdirSync(outDir, { recursive: true });
  const server = base ? null : await startViteServer(5179);
  const profile = mkdtempSync(join(tmpdir(), 'poster-'));
  const devtools = await openDevtools(findChrome(), 9333, profile);
  try {
    await devtools.send('Runtime.enable');
    await devtools.send('Page.enable');
    await devtools.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    const written = [];
    for (const mode of ['day', 'night']) written.push(await capture(devtools.send, base ?? server.url, mode, outDir));
    return written;
  } finally {
    await devtools.close();
    server?.stop();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, outDir] = process.argv.slice(2);
  makePosters({ base, outDir: outDir ? resolve(outDir) : undefined })
    .then((written) => {
      for (const files of written) console.log(`wrote ${files.sharp} and ${files.tiny}`);
      process.exit(0);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
