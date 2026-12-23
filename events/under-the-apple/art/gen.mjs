// Генерация одной картинки ивента через Codex (навык $imagegen, встроенный режим) и копирование в raw/.
//   node events/under-the-apple/art/gen.mjs <ключ> [--v 2] [--edit raw/<файл>.png] [--size 1200x900] [--transparent] [--refs a.png,b.png]
// Промт берётся из prompts/<ключ>.txt (стиль из prompts/_style.txt и урна из prompts/_urn.txt добавляются автоматически,
// если в файле есть строки @style / @urn). Референсы: строки «@ref <путь> | <роль>» в промте и/или --refs.
// Результат: events/under-the-apple/art/raw/<ключ>-v<N>.png. Новые картинки Codex ищем в ~/.codex/generated_images по времени.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, appendFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../../..');
const RAW = join(HERE, 'raw'), PROMPTS = join(HERE, 'prompts'), GEN = join(homedir(), '.codex', 'generated_images');
const COMPANION = join(homedir(), '.claude/plugins/cache/openai-codex/codex/1.0.6/scripts/codex-companion.mjs');
const argv = process.argv.slice(2), key = argv[0];
const arg = (n) => { const i = argv.indexOf(n); return i > 0 ? argv[i + 1] : ''; };
if (!key) { console.error('нужен ключ'); process.exit(1); }
// стоп-флаг: файл STOP рядом — генерировать только ключи, перечисленные в нём (бережём лимит Codex)
if (existsSync(join(HERE, 'STOP')) && !readFileSync(join(HERE, 'STOP'), 'utf8').split(/\s+/).includes(key)) { console.log('STOPPED ' + key); process.exit(4); }

const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8').trim() : '');
let body = read(join(PROMPTS, key + '.txt'));
if (!body) { console.error('нет промта prompts/' + key + '.txt'); process.exit(1); }
const refs = [];
body = body.split('\n').filter((l) => {
  const m = l.match(/^@ref\s+(.+?)\s*\|\s*(.+)$/); if (m) { refs.push([m[1], m[2]]); return false; }
  return true;
}).join('\n');
for (const r of (arg('--refs') || '').split(',').filter(Boolean)) refs.push([r, 'reference']);
body = body.replace(/^@style$/m, read(join(PROMPTS, '_style.txt'))).replace(/^@cutout$/m, read(join(PROMPTS, '_style-cutout.txt'))).replace(/^@urn$/m, read(join(PROMPTS, '_urn.txt')));
const size = arg('--size') || '1200x900', transparent = argv.includes('--transparent'), edit = arg('--edit');
const abs = (p) => resolve(ROOT, p).replaceAll('\\', '/');
for (const [p] of refs) if (!existsSync(abs(p))) { console.error('нет референса ' + p); process.exit(1); }
if (edit && !existsSync(abs(edit))) { console.error('нет файла для правки ' + edit); process.exit(1); }

let v = +arg('--v') || 0;
if (!v) { v = 1; while (existsSync(join(RAW, `${key}-v${v}.png`))) v++; }
const out = join(RAW, `${key}-v${v}.png`);

const lines = [
  'Use the $imagegen skill in its default built-in tool mode (built-in image_gen, highest quality). Do not use the CLI fallback and do not use any API key.',
  'Step 1: open each reference image below with the view_image tool so it is visible in context.',
  ...refs.map(([p, role], i) => `  Image ${i + 1}: ${abs(p)} — ${role}`),
  ...(edit ? [`  Image ${refs.length + 1}: ${abs(edit)} — THE IMAGE TO EDIT. Keep everything not mentioned below exactly the same.`] : []),
  edit ? 'Step 2: make ONE edit of the image to edit with built-in image_gen, as described below.' : 'Step 2: generate exactly ONE image with built-in image_gen.',
  `Target size about ${size} px (pick the closest supported aspect ratio).` + (transparent ? ' Transparent background (real alpha, no white, no checkerboard).' : ''),
  `Step 3: copy the resulting image file to ${out.replaceAll('\\', '/')} (create folders if needed). Do not change any other file in the repository.`,
  'Image description:',
  body,
];
const prompt = lines.join('\n');
mkdirSync(RAW, { recursive: true });

const before = Date.now();
const r = spawnSync(process.execPath, [COMPANION, 'task', '--write', '--fresh', '--model', 'gpt-6-astra', '--effort', 'high', prompt], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 20 * 60e3 });
const tail = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-6).join('\n');
if (!existsSync(out)) { // Codex не скопировал сам — берём самую свежую его картинку
  let best = null;
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f), s = statSync(p); if (s.isDirectory()) walk(p); else if (/\.(png|webp|jpe?g)$/i.test(f) && s.mtimeMs > before && (!best || s.mtimeMs > best.t)) best = { p, t: s.mtimeMs }; } };
  if (existsSync(GEN)) walk(GEN);
  if (best) copyFileSync(best.p, out);
}
const ok = existsSync(out);
appendFileSync(join(HERE, 'gen.log'), `${new Date().toISOString()} ${key} v${v} ${ok ? 'OK' : 'FAIL'} ${Math.round((Date.now() - before) / 1000)}s\n`);
console.log(ok ? `OK ${out}` : `FAIL ${key}\n${tail}`);
process.exit(ok ? 0 : 2);
