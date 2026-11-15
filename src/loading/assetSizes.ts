import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';

import { shipsToProduction } from '../deploy/publicFiles.ts';

const SCENE_FOLDERS = ['scene', 'scene-draft'];
const SCENE_LIBRARY_MODELS = ['library/mascot.glb', 'library/projector.glb'];
const MODULE_ID = 'virtual:asset-sizes';
const RESOLVED_ID = `\0${MODULE_ID}`;

export function collectSizes(publicDir: string, options: { shippedOnly: boolean }): Record<string, number> {
  const candidates = [
    ...SCENE_FOLDERS.flatMap((folder) => {
      const directory = join(publicDir, folder);
      if (!existsSync(directory)) return [];
      return readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => `${folder}/${entry.name}`);
    }),
    ...SCENE_LIBRARY_MODELS.filter((path) => existsSync(join(publicDir, path))),
  ];
  const sizes: Record<string, number> = {};
  for (const path of candidates.sort()) {
    if (options.shippedOnly && !shipsToProduction(path)) continue;
    sizes[path] = statSync(join(publicDir, path)).size;
  }
  return sizes;
}

export function assetSizes(): Plugin {
  let publicDir = '';
  let shippedOnly = false;
  return {
    name: 'asset-sizes',
    configResolved(config) {
      publicDir = resolve(config.root, config.publicDir);
      shippedOnly = config.command === 'build';
    },
    resolveId(id) {
      return id === MODULE_ID ? RESOLVED_ID : null;
    },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      return `export default ${JSON.stringify(collectSizes(publicDir, { shippedOnly }))};`;
    },
    configureServer(server: ViteDevServer) {
      const refresh = (file: string) => {
        if (!resolve(file).startsWith(publicDir)) return;
        const module = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (module) server.moduleGraph.invalidateModule(module);
      };
      server.watcher.on('add', refresh);
      server.watcher.on('change', refresh);
      server.watcher.on('unlink', refresh);
    },
  };
}
