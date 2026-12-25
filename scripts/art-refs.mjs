#!/usr/bin/env node
// Референсы героев для генерации арта: портреты из Deadlock API → art/refs/heroes/<Герой>/ (папка не в git).
// Запуск: node scripts/art-refs.mjs [--force]  — без --force уже скачанные файлы не трогает.
// Политика арта и референсов — CLAUDE.md, раздел 5.
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'art/refs/heroes');
const FORCE = process.argv.includes('--force');
// какие изображения героя берём (PNG — без потерь) и как называем файл
const KINDS = {
  icon_hero_card: 'card.png', // основной портрет
  hero_card_critical: 'card-critical.png', // эмоция: ранен
  hero_card_gloat: 'card-gloat.png', // эмоция: злорадствует
  top_bar_vertical_image: 'vertical.png',
  icon_image_small: 'small.png',
  background_image: 'background.png',
};

const get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { 'User-Agent': 'randomlock-art-refs/1.0' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
};
const exists = (p) => access(p).then(() => true, () => false);

const heroes = (await (await get('https://api.deadlock-api.com/v1/assets/heroes?only_active=true&language=english')).json())
  .filter((h) => h.player_selectable && !h.disabled);
const jobs = [];
for (const h of heroes) {
  const dir = path.join(OUT, h.name.replace(/[<>:"/\\|?*]/g, ''));
  await mkdir(dir, { recursive: true });
  for (const [k, file] of Object.entries(KINDS)) if (h.images && h.images[k]) jobs.push({ url: h.images[k], file: path.join(dir, file) });
}
let ok = 0, skip = 0, fail = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let j; (j = jobs.shift());) {
    if (!FORCE && await exists(j.file)) { skip++; continue; }
    try { await writeFile(j.file, Buffer.from(await (await get(j.url)).arrayBuffer())); ok++; }
    catch (e) { fail++; console.error(e.message); }
  }
}));
console.log(`герои: ${heroes.length}, скачано: ${ok}, уже были: ${skip}, ошибок: ${fail} → ${path.relative(root, OUT)}`);
