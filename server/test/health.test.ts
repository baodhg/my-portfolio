import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import type { Env } from '../src/env.ts';
import { createApp } from '../src/app.ts';

describe('service shell', () => {
  it('answers the health check', async () => {
    const response = await createApp().request('/v1/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('answers an unknown path with a JSON not_found', async () => {
    const response = await createApp().request('/v1/nothing-here');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_found' });
  });
});

describe('module registry', () => {
  it('mounts each module under /v1/<name>', async () => {
    const echo = {
      name: 'echo',
      routes() {
        const routes = new Hono<{ Bindings: Env }>();
        routes.get('/ping', (c) => c.text('pong'));
        return routes;
      },
    };
    const response = await createApp([echo]).request('/v1/echo/ping');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('pong');
  });
});
