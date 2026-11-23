export const APPS = ['blender', 'audience', 'radio'] as const;
export type AppKey = (typeof APPS)[number];

export const WINDOW = { w: 1294, h: 918 };
export const MAIN = { x: 196, y: 49, w: WINDOW.w, h: WINDOW.h, skew: 0 };

export interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
  skew: number;
}

export function slotRect(index: number): Slot {
  return { x: 24, y: 300 + index * 172, w: 150, h: (150 * WINDOW.h) / WINDOW.w, skew: -0.06 };
}

export const others = (key: AppKey): AppKey[] => APPS.filter((app) => app !== key);

export function hitApp(strip: readonly AppKey[], x: number, y: number): AppKey | null {
  for (let i = 0; i < strip.length; i++) {
    const slot = slotRect(i);
    if (x > slot.x && x < slot.x + slot.w && y > slot.y - 10 && y < slot.y + slot.h + 30) return strip[i] ?? null;
  }
  return null;
}

export interface Switcher {
  readonly active: AppKey;
  readonly previous: AppKey | null;
  readonly switchedAt: number;
  since(key: AppKey): number;
  progress(t: number): number;
  tick(t: number): void;
  choose(key: AppKey, t: number): boolean;
}

export function createSwitcher(options: { hold: number; duration: number; auto: boolean; start?: AppKey }): Switcher {
  let active: AppKey = options.start ?? 'blender';
  let previous: AppKey | null = null;
  let switchedAt = -Infinity;
  let cycleFrom = 0;
  const since: Record<AppKey, number> = { blender: 0, audience: 0, radio: 0 };
  const choose = (key: AppKey, t: number): boolean => {
    if (key === active || t - switchedAt < options.duration) return false;
    previous = active;
    active = key;
    switchedAt = t;
    cycleFrom = t;
    since[key] = t + options.duration * 0.6;
    return true;
  };
  return {
    get active() {
      return active;
    },
    get previous() {
      return previous;
    },
    get switchedAt() {
      return switchedAt;
    },
    since: (key) => since[key],
    progress: (t) => Math.min(1, Math.max(0, (t - switchedAt) / options.duration)),
    tick(t) {
      if (options.auto && t - cycleFrom > options.hold) choose(APPS[(APPS.indexOf(active) + 1) % APPS.length] ?? 'blender', t);
    },
    choose,
  };
}
