import type { Mode } from '../scene/manifest.ts';

const LABELS: Record<Mode, string> = { day: 'Day', night: 'Night' };

export function mountModeToggle(button: HTMLButtonElement, current: () => Mode, change: (mode: Mode) => void): void {
  function refresh(): void {
    const mode = current();
    button.textContent = LABELS[mode];
    button.setAttribute('aria-pressed', String(mode === 'night'));
    document.documentElement.dataset.mode = mode;
  }
  button.addEventListener('click', () => {
    change(current() === 'day' ? 'night' : 'day');
    refresh();
  });
  refresh();
}
