export type Mode = 'day' | 'night';

export interface AtlasEntry {
  name: string;
  objects: string[];
  maps: Record<Mode, string>;
}

export interface SceneManifest {
  version: string;
  preview: boolean;
  model: string;
  modes: Mode[];
  atlases: AtlasEntry[];
  sources: string[];
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    verticalFov: number;
  };
}

const DRAFT = new URLSearchParams(window.location.search).has('draft');
const SCENE_BASE = `${import.meta.env.BASE_URL}${DRAFT ? 'scene-draft' : 'scene'}/`;
const MISSING_ASSETS = 'Scene assets are missing. Run "npm run assets" to bake them.';

export async function loadManifest(): Promise<SceneManifest> {
  const response = await fetch(`${SCENE_BASE}scene.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(MISSING_ASSETS);
  try {
    return (await response.json()) as SceneManifest;
  } catch {
    throw new Error(MISSING_ASSETS);
  }
}

export function assetUrl(manifest: SceneManifest, file: string): string {
  return `${SCENE_BASE}${file}?v=${manifest.version}`;
}
