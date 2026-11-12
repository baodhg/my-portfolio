import { createViewer, loadLibrary } from './library/viewer.ts';
import { mountModeToggle } from './ui/modeToggle.ts';

const START_ITEM = 'pc_case';

const canvas = document.querySelector<HTMLCanvasElement>('#stage');
const toggle = document.querySelector<HTMLButtonElement>('#mode-toggle');
const picker = document.querySelector<HTMLSelectElement>('#item');
const notice = document.querySelector<HTMLElement>('#notice');
if (!canvas || !toggle || !picker || !notice) throw new Error('Page is missing the stage, the controls or the notice');

function announce(error: unknown): void {
  if (!notice) return;
  notice.textContent = error instanceof Error ? error.message : String(error);
  notice.hidden = false;
}

async function start(stage: HTMLCanvasElement, button: HTMLButtonElement, select: HTMLSelectElement): Promise<void> {
  const items = await loadLibrary();
  const viewer = createViewer(stage);
  for (const item of items) select.add(new Option(`${item.title}`, item.id));
  const wanted = new URLSearchParams(window.location.search).get('item');
  select.value = items.some((item) => item.id === wanted) ? (wanted ?? START_ITEM) : START_ITEM;
  select.addEventListener('change', () => {
    viewer.show(select.value).catch(announce);
  });
  mountModeToggle(button, viewer.mode, viewer.setMode);
  button.hidden = false;
  select.hidden = false;
  await viewer.show(select.value);
}

start(canvas, toggle, picker).catch(announce);
