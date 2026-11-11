import { createStage } from './scene/stage.ts';
import { mountModeToggle } from './ui/modeToggle.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#stage');
const toggle = document.querySelector<HTMLButtonElement>('#mode-toggle');
const notice = document.querySelector<HTMLElement>('#notice');
if (!canvas || !toggle || !notice) throw new Error('Page is missing the stage, the mode toggle or the notice');

createStage(canvas)
  .then((stage) => {
    mountModeToggle(toggle, stage.mode, stage.setMode);
    toggle.hidden = false;
  })
  .catch((error: unknown) => {
    notice.textContent = error instanceof Error ? error.message : String(error);
    notice.hidden = false;
  });
