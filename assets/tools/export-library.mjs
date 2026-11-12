import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runBlender } from './blender.mjs';
import { readCatalog } from './gallery.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function exportLibrary(ids, outDir = join(ROOT, 'public', 'library')) {
  const target = resolve(outDir);
  mkdirSync(target, { recursive: true });
  const items = readCatalog();
  const wanted = ids.length > 0 ? ids : items.map((item) => item.id);
  const status = runBlender(join(ROOT, 'assets', 'pipeline', 'export_item.py'), [target, ...wanted]);
  const index = items.map((item) => ({ id: item.id, title: item.title, group: item.group, glow: item.glow === true }));
  writeFileSync(join(target, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  return status;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(exportLibrary(process.argv.slice(2)));
}
