import { readdirSync, rmSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

import { shipsToProduction } from './src/deploy/publicFiles.ts';
import { assetSizes } from './src/loading/assetSizes.ts';

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

function pruneUnshippedPublicFiles(): Plugin {
  let outDir = '';
  return {
    name: 'prune-unshipped-public-files',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      for (const file of filesUnder(outDir)) {
        if (!shipsToProduction(relative(outDir, file))) rmSync(file);
      }
      for (const entry of readdirSync(outDir, { withFileTypes: true })) {
        const path = join(outDir, entry.name);
        if (entry.isDirectory() && filesUnder(path).length === 0) rmSync(path, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [pruneUnshippedPublicFiles(), assetSizes()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
