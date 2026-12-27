import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { findChrome, openDevtools, startViteServer, waitFor } from './poster.mjs';

export const PROFILE = {
  width: 2400,
  height: 1200,
  stillWidth: 3200,
  stillHeight: 1600,
  ratio: 2,
  fps: 20,
  seconds: 6,
  fadeFrames: 12,
  settleMs: 3000,
  settleStepMs: 250,
  dataPollMs: 2000,
  quality: 88,
  qualityFloor: 50,
  qualityStride: 4,
  maxAnimatedBytes: 4.5 * 1024 * 1024,
  stillQuality: 90,
  freshHours: 36,
  seekLimitMs: 120_000,
};
const ENTER_TIMEOUT_MS = 600_000;
const DATA_TIMEOUT_MS = 180_000;
const FFMPEG = process.env.FFMPEG_PATH ?? 'ffmpeg';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function profileFiles(mode) {
  return { animated: `room-${mode}.webp`, still: `room-${mode}-still.webp` };
}

export function captureUrl(base, mode, view) {
  const root = base.replace(/\/+$/, '');
  return `${root}/?shot&mode=${mode}${view ? `&view=${view}` : ''}`;
}

export function loopFrames(count, fade) {
  return Array.from({ length: count }, (_, index) => {
    const tail = index - (count - fade);
    return tail < 0 ? { from: index + fade, into: null, weight: 0 } : { from: index + fade, into: tail, weight: (tail + 1) / fade };
  });
}

export async function seekTyping(step, limitMs, stepMs) {
  for (let elapsed = stepMs; elapsed <= limitMs; elapsed += stepMs) {
    if ((await step(stepMs)).pressing) return elapsed;
  }
  return null;
}

export function lowerQuality(quality) {
  const next = quality - PROFILE.qualityStride;
  return next >= PROFILE.qualityFloor ? next : null;
}

export function uploadUrl(endpoint, file) {
  return `${endpoint.replace(/\/+$/, '')}/v1/analytics/room/${file}`;
}

export function isFresh(syncedAt, now, maxHours = PROFILE.freshHours) {
  const at = Date.parse(syncedAt ?? '');
  return Number.isFinite(at) && now.getTime() - at <= maxHours * 3_600_000;
}

const PAGE_HELPERS = `(() => {
  const stage = document.querySelector('#stage');
  const shrink = (width, height) => {
    const out = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(stage, 0, 0, width, height);
    return out;
  };
  const gl = stage.getContext('webgl2');
  const pixel = new Uint8Array(4);
  const render = (ms) => {
    window.roomShot.advance(ms);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  };
  const kept = [];
  const png = (canvas) => canvas.toDataURL('image/png').slice('data:image/png;base64,'.length);
  window.profileShot = {
    step: (ms) => render(ms),
    simulate: (ms) => window.roomShot.advance(ms, false),
    keep(ms, width, height) {
      window.roomShot.advance(ms);
      kept.push(shrink(width, height));
      return kept.length - 1;
    },
    still(ms, width, height) {
      window.roomShot.advance(ms);
      return png(shrink(width, height));
    },
    frame(from, into, weight) {
      const base = kept[from];
      if (into === null) return png(base);
      const out = Object.assign(document.createElement('canvas'), { width: base.width, height: base.height });
      const ctx = out.getContext('2d');
      ctx.drawImage(base, 0, 0);
      ctx.globalAlpha = weight;
      ctx.drawImage(kept[into], 0, 0);
      return png(out);
    },
  };
  return true;
})()`;

function ffmpeg(args) {
  const result = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`ffmpeg failed: ${result.stderr || result.error?.message}`);
}

async function captureMode(send, options) {
  const { base, mode, view, outDir, frames, stillOnly, now } = options;
  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (reply.exceptionDetails) throw new Error(`${expression.slice(0, 60)}: ${reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text}`);
    return reply.result.value;
  };
  await send('Page.navigate', { url: captureUrl(base, mode, view) });
  const entered = () => evaluate("document.documentElement?.dataset.stage === 'entered' && Boolean(window.roomShot)").catch(() => false);
  await waitFor(async () => (await entered()) === true, ENTER_TIMEOUT_MS, `the ${mode} room`);
  await evaluate(PAGE_HELPERS);
  const step = 1000 / PROFILE.fps;
  await waitFor(
    async () => {
      await evaluate(`window.profileShot.step(${step})`);
      await sleep(PROFILE.dataPollMs);
      return evaluate("Boolean(document.documentElement.dataset.githubSyncedAt) && document.documentElement.dataset.live === 'ready'");
    },
    DATA_TIMEOUT_MS,
    'the GitHub numbers and the live feed',
  );
  const syncedAt = await evaluate('document.documentElement.dataset.githubSyncedAt');
  if (!isFresh(syncedAt, now)) throw new Error(`The GitHub numbers were synced at ${syncedAt}, too long ago to publish`);
  for (let elapsed = 0; elapsed < PROFILE.settleMs; elapsed += PROFILE.settleStepMs) await evaluate(`window.profileShot.simulate(${PROFILE.settleStepMs})`);
  const typingAt = await seekTyping((ms) => evaluate(`window.profileShot.simulate(${ms})`), PROFILE.seekLimitMs, step);
  if (typingAt === null) console.warn(`${mode}: the mascot did not start typing within ${PROFILE.seekLimitMs / 1000} s, recording anyway`);
  const files = profileFiles(mode);
  const still = await evaluate(`window.profileShot.still(${step}, ${PROFILE.stillWidth}, ${PROFILE.stillHeight})`);
  const stillPng = join(frames, `${mode}-still.png`);
  writeFileSync(stillPng, Buffer.from(still, 'base64'));
  ffmpeg(['-i', stillPng, '-c:v', 'libwebp', '-quality', String(PROFILE.stillQuality), '-compression_level', '6', join(outDir, files.still)]);
  if (stillOnly) return { mode, syncedAt, files: [files.still] };
  const count = PROFILE.fps * PROFILE.seconds;
  for (let index = 0; index < count + PROFILE.fadeFrames; index++) await evaluate(`window.profileShot.keep(${step}, ${PROFILE.width}, ${PROFILE.height})`);
  const pattern = join(frames, `${mode}-%04d.png`);
  for (const [index, frame] of loopFrames(count, PROFILE.fadeFrames).entries()) {
    const data = await evaluate(`window.profileShot.frame(${frame.from}, ${frame.into}, ${frame.weight})`);
    writeFileSync(pattern.replace('%04d', String(index).padStart(4, '0')), Buffer.from(data, 'base64'));
  }
  const animated = join(outDir, files.animated);
  for (let quality = PROFILE.quality; quality !== null; quality = lowerQuality(quality)) {
    ffmpeg(['-framerate', String(PROFILE.fps), '-i', pattern, '-c:v', 'libwebp_anim', '-quality', String(quality), '-compression_level', '6', '-loop', '0', '-pix_fmt', 'yuv420p', animated]);
    if (statSync(animated).size <= PROFILE.maxAnimatedBytes) break;
    if (lowerQuality(quality) === null) throw new Error(`${files.animated} is still over ${PROFILE.maxAnimatedBytes} bytes at the lowest quality`);
  }
  return { mode, syncedAt, files: [files.animated, files.still] };
}

export async function makeProfileRoom({ base, outDir, modes = ['night', 'day'], view, stillOnly = false, chromeArgs = [] }) {
  mkdirSync(outDir, { recursive: true });
  const server = base ? null : await startViteServer(5183);
  const profile = mkdtempSync(join(tmpdir(), 'profile-room-'));
  const frames = mkdtempSync(join(tmpdir(), 'profile-frames-'));
  const devtools = await openDevtools(findChrome(), 9335, profile, chromeArgs);
  try {
    await devtools.send('Runtime.enable');
    await devtools.send('Page.enable');
    await devtools.send('Emulation.setDeviceMetricsOverride', { width: PROFILE.width, height: PROFILE.height, deviceScaleFactor: 1, mobile: false });
    await devtools.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Ho_Chi_Minh' });
    const written = [];
    for (const mode of modes) written.push(await captureMode(devtools.send, { base: base || server.url, mode, view, outDir, frames, stillOnly, now: new Date() }));
    return written;
  } finally {
    await devtools.close();
    server?.stop();
    for (const dir of [profile, frames]) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

export async function uploadPictures(endpoint, outDir, files, token, fetcher = fetch) {
  if (!token) throw new Error('STATS_INGEST_TOKEN is needed to upload the pictures');
  for (const file of files) {
    const body = readFileSync(join(outDir, file));
    let response;
    try {
      response = await fetcher(uploadUrl(endpoint, file), {
        method: 'PUT',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'image/webp' },
        body,
      });
    } catch {
      throw new Error(`Uploading ${file} failed before receiving a response`);
    }
    if (!response.ok) throw new Error(`Uploading ${file} failed: ${response.status}`);
  }
}

function flag(args, name) {
  const found = args.find((arg) => arg.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [base, outDir] = args.filter((arg) => !arg.startsWith('--'));
  if (!outDir) {
    console.error('usage: node assets/tools/profile-room.mjs <site url> <output folder> [--modes=night,day] [--view=x,y,z,tx,ty,tz,fov] [--still-only] [--software-gl] [--upload=https://api.example]');
    process.exit(2);
  }
  const started = Date.now();
  const ingest = process.env.STATS_INGEST_TOKEN;
  delete process.env.STATS_INGEST_TOKEN;
  makeProfileRoom({
    base,
    outDir: resolve(outDir),
    modes: flag(args, 'modes')?.split(',') ?? ['night', 'day'],
    view: flag(args, 'view'),
    stillOnly: args.includes('--still-only'),
    chromeArgs: args.includes('--software-gl') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [],
  })
    .then(async (written) => {
      for (const entry of written) console.log(`${entry.mode}: ${entry.files.join(', ')} (numbers synced ${entry.syncedAt})`);
      const endpoint = flag(args, 'upload');
      if (endpoint) {
        await uploadPictures(endpoint, resolve(outDir), written.flatMap((entry) => entry.files), ingest);
        console.log('uploaded');
      }
      console.log(`done in ${Math.round((Date.now() - started) / 1000)} s`);
      process.exit(0);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
