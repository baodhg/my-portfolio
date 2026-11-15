import { createStage } from './scene/stage.ts';
import { mountModeToggle } from './ui/modeToggle.ts';
import { mountReadout } from './ui/readout.ts';

const PREVIEW_NOTICE = 'Preview-quality lighting. Run "npm run assets" for the full bake.';

const canvas = document.querySelector<HTMLCanvasElement>('#stage');
const toggle = document.querySelector<HTMLButtonElement>('#mode-toggle');
const notice = document.querySelector<HTMLElement>('#notice');
const readout = document.querySelector<HTMLElement>('#readout');
if (!canvas || !toggle || !notice || !readout) throw new Error('Page is missing the stage, the mode toggle, the notice or the readout');

function announce(message: string): void {
  if (!notice) return;
  notice.textContent = message;
  notice.hidden = false;
}

createStage(canvas)
  .then((stage) => {
    const query = new URLSearchParams(window.location.search);
    if (query.get('mode') === 'night') stage.setMode('night');
    stage.showProject(query.get('show'));
    mountModeToggle(toggle, stage.mode, stage.setMode);
    toggle.hidden = false;
    mountReadout(readout, { objects: stage.objects, lightmaps: stage.lightmaps }, stage.reading);
    if (stage.previewQuality) announce(PREVIEW_NOTICE);
  })
  .catch((error: unknown) => {
    announce(error instanceof Error ? error.message : String(error));
  });
