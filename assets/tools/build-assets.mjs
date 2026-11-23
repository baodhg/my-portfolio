import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runBlender } from './blender.mjs';
import { captureScreens } from './screens.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, 'public', process.argv.includes('--draft') ? 'scene-draft' : 'scene');
const preview = process.argv.includes('--preview');

mkdirSync(OUT_DIR, { recursive: true });
try {
  console.log(`captured ${(await captureScreens()).join(', ')} from the web screens`);
} catch (error) {
  console.warn(`Screen capture skipped, baking the built-in screen images: ${error instanceof Error ? error.message : error}`);
}
process.exit(runBlender(join(ROOT, 'assets', 'pipeline', 'export.py'), [OUT_DIR], preview ? { BAKE_PREVIEW: '1' } : {}));
