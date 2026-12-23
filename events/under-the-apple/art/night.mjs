// Ночная очередь: генерирует по порядку jobs.mjs всё, чего ещё нет в raw/, по одной картинке за вызов.
//   node events/under-the-apple/art/night.mjs [--only key1,key2] [--from key] [--redo key] [--max N]
// Первую версию сразу кладёт в raw/sel/<ключ>.png (выбранная), если выбранной ещё нет: по ней рисуются следующие кадры.
// Если нужного референса (место этапа, бегун) ещё нет — задание пропускается до следующего прохода.
import { spawnSync } from 'node:child_process';
import { existsSync, copyFileSync, readdirSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JOBS, BASE, placeRef } from './jobs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../../..'), RAW = join(HERE, 'raw'), SEL = join(RAW, 'sel');
const argv = process.argv.slice(2), arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : ''; };
const only = arg('--only').split(',').filter(Boolean), redo = arg('--redo').split(',').filter(Boolean), max = +arg('--max') || 999;
let started = !arg('--from');
mkdirSync(SEL, { recursive: true });
spawnSync(process.execPath, [join(HERE, 'jobs.mjs')], { stdio: 'inherit' }); // пересобрать промты
const has = (k) => readdirSync(RAW).some((f) => f.startsWith(k + '-v') && f.endsWith('.png'));
const log = (s) => { console.log(s); appendFileSync(join(HERE, 'night-queue.log'), `${new Date().toISOString()} ${s}\n`); };
let done = 0;
for (const j of JOBS) {
  if (!started) { if (j.key === arg('--from')) started = true; else continue; }
  if (only.length && !only.includes(j.key)) continue;
  if (has(j.key) && !redo.includes(j.key)) continue;
  if (done >= max) break;
  const need = [...(j.place ? [placeRef(j.place)] : []), ...((j.refs || []).map((r) => r.split(' | ')[0]))].filter((p) => p.includes('/raw/sel/'));
  const miss = need.filter((p) => !existsSync(resolve(ROOT, p)));
  if (miss.length) { log(`SKIP ${j.key}: нет ${miss.join(', ')}`); continue; }
  const args = [join(HERE, 'gen.mjs'), j.key, '--size', j.size || '1200x900'];
  if (j.t) args.push('--transparent');
  if (j.edit) args.push('--edit', j.edit.replace('raw/earnest-v1.png', 'raw/sel/earnest.png'));
  log(`GEN ${j.key}`);
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = (r.stdout || '').trim().split('\n').at(-1) || (r.stderr || '').trim().split('\n').at(-1);
  log(`${r.status === 0 ? 'OK ' : 'ERR'} ${j.key}: ${out}`);
  if (r.status === 0) {
    const sel = join(SEL, j.key + '.png'), v = readdirSync(RAW).filter((f) => f.startsWith(j.key + '-v') && f.endsWith('.png')).sort().at(-1);
    if (!existsSync(sel) && v) copyFileSync(join(RAW, v), sel);
    done++;
  } else if (/limit|quota|rate/i.test((r.stdout || '') + (r.stderr || ''))) { log('STOP: похоже на лимит Codex'); process.exit(3); }
}
log(`проход закончен, сгенерировано ${done}`);
