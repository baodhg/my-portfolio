import { APPS, type AppKey } from './macbook/switcher.ts';

type Point = [number, number, number];

export interface ShotView {
  position: Point;
  target: Point;
  fov: number;
}

export interface Shot {
  ratio: number;
  app: AppKey;
  view: ShotView;
}

export const PROFILE_VIEW: ShotView = { position: [-0.33, 1.56, 2.38], target: [-0.31, 1.1, -0.05], fov: 25.5 };
export const HIDDEN_IN_SHOT = ['chair', 'microphone'] as const;

const DEFAULT_RATIO = 2;
const MIN_RATIO = 1;
const MAX_RATIO = 4;
const DEFAULT_APP: AppKey = 'audience';

function viewFrom(raw: string | null): ShotView | null {
  const numbers = raw?.split(',').map(Number) ?? [];
  if (numbers.length !== 7 || numbers.some((value) => !Number.isFinite(value))) return null;
  const [x, y, z, tx, ty, tz, fov] = numbers as [number, number, number, number, number, number, number];
  return { position: [x, y, z], target: [tx, ty, tz], fov };
}

export function shotOptions(query: URLSearchParams): Shot | null {
  if (!query.has('shot')) return null;
  const asked = Number.parseFloat(query.get('ratio') ?? '');
  const ratio = Number.isFinite(asked) ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, asked)) : DEFAULT_RATIO;
  const app = APPS.find((key) => key === query.get('app')) ?? DEFAULT_APP;
  return { ratio, app, view: viewFrom(query.get('view')) ?? PROFILE_VIEW };
}
