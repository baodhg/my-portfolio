import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runBlender } from './blender.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, 'public', process.argv.includes('--draft') ? 'scene-draft' : 'scene');
const preview = process.argv.includes('--preview');

mkdirSync(OUT_DIR, { recursive: true });
process.exit(runBlender(join(ROOT, 'assets', 'pipeline', 'export.py'), [OUT_DIR], preview ? { BAKE_PREVIEW: '1' } : {}));
