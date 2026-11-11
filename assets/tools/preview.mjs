import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runBlender } from './blender.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function renderPreview(moduleName, builder, outDir = join(ROOT, 'previews'), env = {}) {
  const target = resolve(outDir);
  mkdirSync(target, { recursive: true });
  return runBlender(join(ROOT, 'pipeline', 'render_part.py'), [moduleName, builder, target], env);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [moduleName, builder, outDir] = process.argv.slice(2);
  if (!moduleName || !builder) {
    console.error('Usage: node assets/tools/preview.mjs <module> <builder> [out-dir]');
    process.exit(2);
  }
  process.exit(renderPreview(moduleName, builder, outDir));
}
