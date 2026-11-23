import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { findChrome, openDevtools, startViteServer, waitFor } from './poster.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SCREENS = { dashboard: [1720, 818], phone: [1290, 2796], macbook: [1512, 982] };

export async function captureScreens({ base, outDir = join(ROOT, 'assets', 'screens') } = {}) {
  mkdirSync(outDir, { recursive: true });
  const server = base ? null : await startViteServer(5180);
  const profile = mkdtempSync(join(tmpdir(), 'screens-'));
  const devtools = await openDevtools(findChrome(), 9334, profile);
  try {
    await devtools.send('Runtime.enable');
    await devtools.send('Page.enable');
    const written = [];
    for (const [name, [width, height]] of Object.entries(SCREENS)) {
      await devtools.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await devtools.send('Page.navigate', { url: `${base ?? server.url}/assets/tools/screens/index.html?screen=${name}` });
      let title = '';
      await waitFor(async () => {
        const { result } = await devtools.send('Runtime.evaluate', { expression: 'document.title', returnByValue: true });
        title = result.value;
        return title === 'ready' || String(title).startsWith('failed');
      }, 60_000, `the ${name} screen`);
      if (title !== 'ready') throw new Error(`${name}: ${title}`);
      const shot = await devtools.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
      writeFileSync(join(outDir, `${name}.png`), Buffer.from(shot.data, 'base64'));
      written.push(`${name}.png`);
    }
    return written;
  } finally {
    await devtools.close();
    server?.stop();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  captureScreens({ base: process.argv[2] })
    .then((written) => {
      console.log(`wrote ${written.join(', ')}`);
      process.exit(0);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
