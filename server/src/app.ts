import { Hono } from 'hono';
import { modules, type Api, type ApiModule } from './modules/registry.ts';

export function createApp(installed: readonly ApiModule[] = modules): Api {
  const app: Api = new Hono();
  app.get('/v1/health', (c) => c.json({ ok: true }));
  for (const module of installed) app.route(`/v1/${module.name}`, module.routes());
  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: 'internal' }, 500);
  });
  return app;
}
