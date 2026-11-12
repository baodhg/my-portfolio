import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderPreview } from './preview.mjs';

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..');
const VIEWS = ['front', 'side', 'back', 'iso'];

export function readCatalog() {
  return JSON.parse(readFileSync(join(ASSETS, 'catalog.json'), 'utf8')).items;
}

function millimetres(size) {
  return size.map((metres) => Math.round(metres * 1000)).join(' × ');
}

export function galleryHtml(items) {
  const cards = items
    .map((item) => {
      const views = VIEWS.map((view) => `<img src="${item.builder}-${view}.png" alt="${item.title}, ${view} view" loading="lazy" />`).join('');
      return [
        `<article id="${item.id}">`,
        `<header><h2>${item.title}</h2><p>${item.group} · ${millimetres(item.size)} mm</p></header>`,
        `<img class="beauty" src="${item.builder}-beauty.png" alt="${item.title}" loading="lazy" />`,
        ...(item.glow ? [`<img class="beauty night" src="${item.builder}-night.png" alt="${item.title}, lit in the dark" loading="lazy" />`] : []),
        `<div class="views">${views}</div>`,
        '</article>',
      ].join('\n');
    })
    .join('\n');
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<title>Object library</title>',
    '<style>',
    'body { margin: 0; padding: 32px 16px 64px; background: #e8e9ec; color: #17181a; font: 15px/1.5 system-ui, sans-serif; }',
    'h1 { max-width: 1100px; margin: 0 auto 24px; font-size: 22px; }',
    'main { max-width: 1100px; margin: 0 auto; display: grid; gap: 28px; }',
    'article { background: #fff; border-radius: 12px; padding: 20px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08); }',
    'header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; margin-bottom: 12px; }',
    'h2 { margin: 0; font-size: 18px; }',
    'header p { margin: 0; color: #5c5d61; font-variant-numeric: tabular-nums; }',
    'img { display: block; width: 100%; height: auto; border-radius: 8px; }',
    '.night { margin-top: 8px; }',
    '.views { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 8px; }',
    '@media (max-width: 640px) { .views { grid-template-columns: repeat(2, 1fr); } }',
    '</style>',
    '</head>',
    '<body>',
    `<h1>Object library · ${items.length} items</h1>`,
    `<main>\n${cards}\n</main>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2);
  const items = readCatalog();
  const outDir = join(ASSETS, 'previews');
  let failed = 0;
  for (const item of items) {
    if (wanted.length > 0 && !wanted.includes(item.id)) continue;
    failed += renderPreview(item.module, item.builder, outDir) === 0 ? 0 : 1;
  }
  writeFileSync(join(outDir, 'index.html'), galleryHtml(items));
  process.exit(failed === 0 ? 0 : 1);
}
