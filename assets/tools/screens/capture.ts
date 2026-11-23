import { Group, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Texture, Vector3 } from 'three';

import { createRadio } from '../../../src/audio/radio.ts';
import { loadFaces } from '../../../src/canvas/paint.ts';
import { parseGithubSummary } from '../../../src/github/summary.ts';
import { DASHBOARD_HEIGHT, DASHBOARD_WIDTH, drawDashboard } from '../../../src/scene/github/dashboard.ts';
import { createMacbook } from '../../../src/scene/macbook/shell.ts';
import { drawLockScreen } from '../../../src/scene/phoneScreen.ts';
import sample from './sample.json';

const NOW = new Date('2026-11-23T12:18:00Z');
const FEED = { countries: [{ country: 'VN', views: 18 }, { country: 'US', views: 3 }, { country: 'TW', views: 1 }], events: [{ name: 'enter_room', country: 'VN', minutesAgo: 0, project: null }], visitors: 10, you: null };

async function capture(): Promise<void> {
  const which = new URLSearchParams(window.location.search).get('screen') ?? 'dashboard';
  const summary = parseGithubSummary(sample);
  const canvas = document.querySelector<HTMLCanvasElement>('#screen');
  const ctx = canvas?.getContext('2d');
  if (!summary || !canvas || !ctx) throw new Error('capture page could not start');
  await loadFaces('AaBb09 ·—→−’%+#…');
  if (which === 'dashboard') {
    canvas.width = DASHBOARD_WIDTH;
    canvas.height = DASHBOARD_HEIGHT;
    drawDashboard(ctx, summary, NOW);
  } else if (which === 'phone') {
    canvas.width = 1290;
    canvas.height = 2796;
    drawLockScreen(ctx, summary, NOW, { locale: 'en-US', timeZone: 'Asia/Ho_Chi_Minh' });
  } else {
    const room = new Group();
    const material = new MeshStandardMaterial({ name: 'screen_code' });
    material.emissiveMap = new Texture();
    room.add(new Mesh(new PlaneGeometry(1.5, 1), material));
    room.updateMatrixWorld(true);
    const camera = new PerspectiveCamera(40, 1.5, 0.1, 100);
    camera.position.set(0, 0, 2.4);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const stats = { objects: 120, vertices: 183009, triangles: 316000, materials: 75, atlases: 6, maps: 12, atlasSizes: '512² – 2048²', exrMB: 42, glbMB: 19, preview: false };
    const mac = createMacbook(room, { camera, target: new Vector3(), radio: createRadio({ storage: null }), constrained: false, reducedMotion: true, stats, live: async () => FEED });
    if (!mac) throw new Error('MacBook screen was not created');
    canvas.width = 1512;
    canvas.height = 982;
    const started = performance.now();
    await new Promise<void>((done) => {
      const tick = (now: number) => {
        mac.update(now);
        if (now - started < 2500) return void requestAnimationFrame(tick);
        ctx.drawImage(material.emissiveMap?.image as CanvasImageSource, 0, 0, 1512, 982);
        done();
      };
      requestAnimationFrame(tick);
    });
  }
  document.title = 'ready';
}

capture().catch((error: unknown) => {
  document.title = `failed: ${error instanceof Error ? error.message : String(error)}`;
});
