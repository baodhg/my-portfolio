import { NUMBER } from '../canvas/paint.ts';

export interface WallTip {
  show(day: { date: string; count: number }, clientX: number, clientY: number): void;
  hide(): void;
}

export function tipText(day: { date: string; count: number }, locale?: string): string {
  const date = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day.date}T00:00:00Z`));
  return `${NUMBER.format(day.count)} ${day.count === 1 ? 'contribution' : 'contributions'} · ${date}`;
}

export function mountWallTip(parent: HTMLElement): WallTip {
  const tip = document.createElement('div');
  tip.setAttribute('role', 'tooltip');
  Object.assign(tip.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    pointerEvents: 'none',
    padding: '7px 10px',
    borderRadius: '9px',
    font: "500 12px/1 'JetBrains Mono', ui-monospace, Consolas, monospace",
    color: '#eef2fb',
    background: 'rgba(10, 12, 20, 0.86)',
    border: '1px solid rgba(53, 214, 255, 0.35)',
    whiteSpace: 'nowrap',
    zIndex: '5',
    opacity: '0',
    transition: 'opacity 120ms ease',
  });
  parent.append(tip);
  let shown = '';
  return {
    show(day, clientX, clientY) {
      const next = tipText(day);
      if (next !== shown) tip.textContent = shown = next;
      tip.style.transform = `translate(${Math.round(clientX + 14)}px, ${Math.round(clientY - 34)}px)`;
      tip.style.opacity = '1';
    },
    hide() {
      tip.style.opacity = '0';
    },
  };
}
