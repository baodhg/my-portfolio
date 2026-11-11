import type { Mode } from '../scene/manifest.ts';

const LABELS: Record<Mode, string> = { day: 'Day', night: 'Night' };
const OTHER: Record<Mode, Mode> = { day: 'night', night: 'day' };

export function mountModeToggle(button: HTMLButtonElement, current: () => Mode, change: (mode: Mode) => void): void {
  function refresh(): void {
    const mode = current();
    button.textContent = LABELS[mode];
    button.setAttribute('aria-label', `Lighting: ${LABELS[mode]}. Switch to ${LABELS[OTHER[mode]]}.`);
    document.documentElement.dataset.mode = mode;
  }
  button.addEventListener('click', () => {
    change(OTHER[current()]);
    refresh();
  });
  refresh();
}
