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

export const SCENE_BASE = `${import.meta.env.BASE_URL}scene/`;

export async function loadManifest(): Promise<SceneManifest> {
  const response = await fetch(`${SCENE_BASE}scene.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Scene manifest request failed with status ${response.status}`);
  return (await response.json()) as SceneManifest;
}

export function assetUrl(manifest: SceneManifest, file: string): string {
  return `${SCENE_BASE}${file}?v=${manifest.version}`;
}
