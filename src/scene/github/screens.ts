import type { Object3D, Raycaster } from 'three';

import { loadFaces } from '../../canvas/paint.ts';
import type { GithubSummary } from '../../github/summary.ts';
import { liveScreen } from '../liveScreen.ts';
import { createContributionWall, type WallCell } from '../contributionWall.ts';
import { createPhoneScreen } from '../phoneScreen.ts';
import { DASHBOARD_HEIGHT, DASHBOARD_WIDTH, drawDashboard } from './dashboard.ts';

const WIDE_SCREEN = 'screen_wide';
const REDRAW_MS = 60_000;
const DASHBOARD_DENSITY = 2;
const DASHBOARD_GLYPHS = 'AaBbCcDdEeFfGgHhIiJjKkLlMmNnOoPpQqRrSsTtUuVvWwXxYyZz0123456789 ·—→−’%+:#';

export interface GithubScreens {
  show(summary: GithubSummary): Promise<void>;
  update(nowMs: number): void;
  pick(ray: Raycaster): WallCell | null;
}

export function createGithubScreens(room: Object3D): GithubScreens {
  const wide = liveScreen(room, WIDE_SCREEN, DASHBOARD_WIDTH, DASHBOARD_HEIGHT, DASHBOARD_DENSITY);
  const phone = createPhoneScreen(room);
  const wall = createContributionWall(room);
  let summary: GithubSummary | null = null;
  let ready = false;
  let drawnAt = -Infinity;

  function draw(nowMs: number): void {
    if (!summary || !ready) return;
    drawnAt = nowMs;
    if (wide) {
      drawDashboard(wide.context, summary, new Date());
      wide.present();
    }
  }

  return {
    show(next) {
      summary = next;
      phone?.show(next);
      return loadFaces(DASHBOARD_GLYPHS + next.login).then(() => {
        ready = true;
        wall.show(next);
        draw(performance.now());
      });
    },
    update(nowMs) {
      phone?.update(new Date());
      if (ready && nowMs - drawnAt >= REDRAW_MS) draw(nowMs);
    },
    pick: (ray) => wall.pick(ray),
  };
}
