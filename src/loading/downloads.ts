import type { Mode } from '../scene/manifest.ts';

export type DownloadKind = 'model' | 'lightmap';

export interface Download {
  id: string;
  label: string;
  url: string;
  bytes: number | null;
  kind: DownloadKind;
}

export type AssetSizes = Readonly<Record<string, number>>;

export interface DownloadSource {
  model: string;
  modes: readonly Mode[];
  atlases: readonly { name: string; maps: Record<Mode, string> }[];
}

export interface ExtraModel {
  path: string;
  label: string;
  url: string;
}

export interface DownloadPlanOptions {
  folder: string;
  sizes: AssetSizes;
  urlFor: (file: string) => string;
  extras?: readonly ExtraModel[];
}

export class DownloadError extends Error {
  readonly id: string;

  constructor(id: string, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = 'DownloadError';
    this.id = id;
  }
}

export async function blameOn<T>(id: string, work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw error instanceof DownloadError ? error : new DownloadError(id, error);
  }
}

export function downloadId(folder: string, file: string): string {
  return `${folder}/${file}`;
}

export function planDownloads(manifest: DownloadSource, options: DownloadPlanOptions): Download[] {
  const { folder, sizes, urlFor, extras = [] } = options;
  const sceneFile = (file: string, label: string, kind: DownloadKind): Download => {
    const id = downloadId(folder, file);
    return { id, label, url: urlFor(file), bytes: sizes[id] ?? null, kind };
  };
  return [
    sceneFile(manifest.model, 'scene', 'model'),
    ...manifest.atlases.flatMap((atlas) =>
      manifest.modes.map((mode) => sceneFile(atlas.maps[mode], `${atlas.name} · ${mode}`, 'lightmap')),
    ),
    ...extras.map((extra) => ({
      id: extra.path,
      label: extra.label,
      url: extra.url,
      bytes: sizes[extra.path] ?? null,
      kind: 'model' as const,
    })),
  ];
}
