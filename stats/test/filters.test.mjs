import assert from 'node:assert/strict';
import { test } from 'node:test';

import { classify, languageOf, sundayOf, vietnamHour } from '../src/filters.mjs';

test('drops lockfiles, build output, images, minified and generated sources', () => {
  for (const path of ['package-lock.json', 'web/pnpm-lock.yaml', 'dist/app.js', 'vendor/x/y.go', 'logo.png', 'a.min.js', 'lib/model.g.dart', 'lib/model.freezed.dart', 'Forms/Main.Designer.cs', 'Data/Migrations/2024_init.cs', 'AppModelSnapshot.cs', 'prisma/migrations/2024/migration.sql']) {
    assert.equal(classify(path), 'noise', path);
  }
});

test('keeps real code, including scripts under bin', () => {
  for (const path of ['bin/flow.mjs', 'src/main.ts', 'server/db/goose/001_init.sql', 'cmd/api/main.go']) assert.equal(classify(path), 'code', path);
});

test('files markdown, json, yaml and xml under docs and config', () => {
  for (const path of ['README.md', 'tsconfig.json', '.github/workflows/ci.yml', 'pom.xml']) assert.equal(classify(path), 'docs', path);
});

test('names languages by extension and groups the rest as Other', () => {
  assert.deepEqual(languageOf('src/a.tsx'), { name: 'TypeScript', color: '#3178c6' });
  assert.deepEqual(languageOf('Makefile'), { name: 'Other', color: '#3a4150' });
});

test('buckets dates by the Sunday that starts their week, and hours by Vietnam time', () => {
  assert.equal(sundayOf('2025-07-09T10:00:00Z'), '2025-07-06');
  assert.equal(sundayOf('2025-07-06T00:00:00Z'), '2025-07-06');
  assert.equal(vietnamHour('2026-11-21T09:00:00Z'), 16);
});
