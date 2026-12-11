import { FLOW_REFRESH_MS, loadFlowSummary, setCurrentFlow } from './flow/summary.ts';
import { loadGithubSummary } from './github/summary.ts';
import { liveUrl, loadLiveFeed, untilLoaded } from './scene/macbook/liveFeed.ts';
import { DownloadError } from './loading/downloads.ts';
import { mountLoader } from './loading/loaderView.ts';
import { createProgress } from './loading/progress.ts';
import { sceneDownloads } from './loading/sceneDownloads.ts';
import { loadManifest } from './scene/manifest.ts';
import { shotOptions } from './scene/shot.ts';
import { createStage, type Stage, type StageLoadReport } from './scene/stage.ts';
import { OPT_OUT_KEY, VISITOR_KEY, apiEndpoint, startTelemetry } from './telemetry/telemetry.ts';
import { mountModeToggle } from './ui/modeToggle.ts';
import { mountSoundToggle } from './ui/soundToggle.ts';
import { mountReadout } from './ui/readout.ts';

const SHOT_FEED_ATTEMPTS = 20;
const DEFAULT_PROJECT = 'flow';
const SHOT_FEED_PAUSE_MS = 1500;
const PREVIEW_NOTICE = 'Preview-quality lighting. Run "npm run assets" for the full bake.';

const canvas = document.querySelector<HTMLCanvasElement>('#stage');
const toggle = document.querySelector<HTMLButtonElement>('#mode-toggle');
const soundButton = document.querySelector<HTMLButtonElement>('#sound-toggle');
const notice = document.querySelector<HTMLElement>('#notice');
const readout = document.querySelector<HTMLElement>('#readout');
const loaderRoot = document.querySelector<HTMLElement>('#loader');
if (!canvas || !toggle || !notice || !readout || !loaderRoot) {
  throw new Error('Page is missing the stage, the mode toggle, the notice, the readout or the loader');
}
const loader = mountLoader(loaderRoot);
const query = new URLSearchParams(window.location.search);
const shot = shotOptions(query);
let entered = false;
const endpoint = apiEndpoint({ configured: import.meta.env.VITE_API_URL, production: import.meta.env.PROD, hostname: window.location.hostname });
const telemetry = shot
  ? null
  : startTelemetry(endpoint, () => ({ entered, mode: document.documentElement.dataset.mode === 'night' ? 'night' : 'day' }));

declare global {
  interface Window {
    roomShot?: Pick<Stage, 'advance'>;
  }
}

function githubSource(query: URLSearchParams): { endpoint: string | null; url?: string } {
  const sample = import.meta.env.DEV ? query.get('github') : null;
  return sample ? { endpoint: null, url: sample } : { endpoint };
}

function storedVisitor(): string | null {
  try {
    return window.localStorage.getItem(OPT_OUT_KEY) ? null : window.localStorage.getItem(VISITOR_KEY);
  } catch {
    return null;
  }
}

function announce(message: string): void {
  if (!notice) return;
  notice.textContent = message;
  notice.hidden = false;
}

async function start(stageCanvas: HTMLCanvasElement): Promise<void> {
  const manifest = await loadManifest();
  const downloads = sceneDownloads(manifest);
  const progress = createProgress(downloads);
  loader.track(progress, downloads, `build ${manifest.version}${manifest.preview ? ' · preview bake' : ''}`);
  const report: StageLoadReport = {
    bytes: (id, loaded, total) => progress.received(id, loaded, total, performance.now()),
    fetched: (id) => progress.finished(id, performance.now()),
    processed: (id) => progress.processed(id),
    step: (phase, done, count) => progress.step(phase, done, count),
  };
  const stage = await createStage(stageCanvas, manifest, report, shot);
  const marks = document.documentElement.dataset;
  const summaryLoad = () => loadGithubSummary(githubSource(query));
  void (shot ? untilLoaded(summaryLoad, SHOT_FEED_ATTEMPTS, SHOT_FEED_PAUSE_MS)() : summaryLoad()).then(async (summary) => {
    if (!summary) return;
    await stage.showGithub(summary);
    marks.githubSyncedAt = summary.syncedAt;
  });
  const refreshFlow = async () => {
    const summary = await loadFlowSummary({ endpoint });
    if (!summary || summary.syncedAt === marks.flowSyncedAt) return;
    setCurrentFlow(summary);
    stage.repaintProject('flow');
    marks.flowSyncedAt = summary.syncedAt;
  };
  void refreshFlow();
  if (!shot) window.setInterval(() => document.visibilityState === 'visible' && void refreshFlow(), FLOW_REFRESH_MS);
  const live = shot ? untilLoaded(() => loadLiveFeed(liveUrl(endpoint, null)), SHOT_FEED_ATTEMPTS, SHOT_FEED_PAUSE_MS) : () => loadLiveFeed(liveUrl(endpoint, storedVisitor()));
  stage.setLiveSource(async () => {
    const feed = await live();
    if (feed) marks.live = 'ready';
    return feed;
  });
  const hold = shot !== null || query.has('hold');
  const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  stage.setMode(loader.chosenMode(), true);
  if (shot) stage.showProject(query.get('show'));
  if (!shot && (animate || hold)) stage.prepareOpening();
  await loader.finished();
  const readyAt = performance.now();
  stage.setMode(loader.chosenMode(), true);
  loader.onModeChange((mode) => {
    stage.setMode(mode);
    telemetry?.track('mode_change', { mode, from: 'loader' });
  });
  if (!hold) await loader.awaitEnter();
  telemetry?.track('enter_room', { loadMs: Math.round(readyAt), waitMs: Math.round(performance.now() - readyAt), mode: stage.mode() });
  telemetry?.flush();
  loader.leave();
  await stage.enter({ animate, hold });
  entered = true;
  if (!shot)
    void stage.whenSteady().then(() => {
      stage.showProject(query.get('show') ?? DEFAULT_PROJECT);
      if (!hold) stage.focusProjector(animate);
    });
  if (shot) {
    window.roomShot = { advance: (milliseconds, draw) => stage.advance(milliseconds, draw) };
    marks.stage = 'entered';
    return;
  }
  document.documentElement.dataset.stage = 'entered';
  stage.onProjectOpen((project) => telemetry?.track('project_open', { project }));
  if (toggle) {
    mountModeToggle(toggle, stage.mode, (mode) => {
      stage.setMode(mode);
      telemetry?.track('mode_change', { mode, from: 'toggle' });
    });
    toggle.hidden = false;
    toggle.focus({ preventScroll: true });
  }
  if (soundButton) {
    mountSoundToggle(soundButton, stage.sound);
    soundButton.hidden = false;
  }
  if (readout) mountReadout(readout, { objects: stage.objects, lightmaps: stage.lightmaps }, stage.reading);
  if (stage.previewQuality) announce(PREVIEW_NOTICE);
}

if (!document.documentElement.classList.contains('no-webgl')) {
  start(canvas).catch((error: unknown) => {
    loader.fail(error instanceof Error ? error.message : String(error), error instanceof DownloadError ? error.id : undefined);
  });
}
