export interface Reading {
  framesPerSecond: number;
  drawCalls: number;
  triangles: number;
  width: number;
  height: number;
}

export interface Inventory {
  objects: number;
  lightmaps: number;
}

const REFRESH_MS = 500;

export function compact(count: number): string {
  if (count < 1000) return String(Math.round(count));
  if (count < 1_000_000) return `${(count / 1000).toFixed(count < 10_000 ? 1 : 0)}k`;
  return `${(count / 1_000_000).toFixed(count < 10_000_000 ? 2 : 1)}M`;
}

export function clockText(now: Date): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function mountReadout(panel: HTMLElement, inventory: Inventory, read: () => Reading): void {
  const slot = (name: string): HTMLElement => {
    const found = panel.querySelector<HTMLElement>(`[data-readout="${name}"]`);
    if (!found) throw new Error(`Readout is missing the "${name}" slot`);
    return found;
  };
  const frames = slot('frames');
  const draws = slot('draws');
  const triangles = slot('triangles');
  const pixels = slot('pixels');
  const clock = slot('clock');
  slot('objects').textContent = String(inventory.objects);
  slot('lightmaps').textContent = String(inventory.lightmaps);
  function refresh(): void {
    const reading = read();
    frames.textContent = String(Math.round(reading.framesPerSecond));
    draws.textContent = compact(reading.drawCalls);
    triangles.textContent = compact(reading.triangles);
    pixels.textContent = `${reading.width} × ${reading.height}`;
    clock.textContent = clockText(new Date());
  }
  refresh();
  window.setInterval(refresh, REFRESH_MS);
  panel.hidden = false;
}
