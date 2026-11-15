import sizes from 'virtual:asset-sizes';

import {
  assetUrl,
  MASCOT_MODEL,
  MASCOT_MODEL_PATH,
  PROJECTOR_MODEL,
  PROJECTOR_MODEL_PATH,
  SCENE_FOLDER,
  type SceneManifest,
} from '../scene/manifest.ts';
import { type Download, downloadId, planDownloads } from './downloads.ts';

export function sceneDownloads(manifest: SceneManifest): Download[] {
  return planDownloads(manifest, {
    folder: SCENE_FOLDER,
    sizes,
    urlFor: (file) => assetUrl(manifest, file),
    extras: [
      { path: MASCOT_MODEL_PATH, label: 'mascot', url: MASCOT_MODEL },
      { path: PROJECTOR_MODEL_PATH, label: 'projector', url: PROJECTOR_MODEL },
    ],
  });
}

export function sceneFileId(file: string): string {
  return downloadId(SCENE_FOLDER, file);
}
