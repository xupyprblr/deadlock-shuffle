// Галерея всех вариантов по порядку истории: raw/review.html (открыть в браузере, файлы рядом).
//   node events/under-the-apple/art/review.mjs
// Пометки — marks.json: { "<ключ>": { "redo": "что не так", "pick": "v2" } }. Выбранная версия — та, что лежит в raw/sel/.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JOBS } from './jobs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), RAW = join(HERE, 'raw'), SEL = join(RAW, 'sel');
const marks = existsSync(join(HERE, 'marks.json')) ? JSON.parse(readFileSync(join(HERE, 'marks.json'), 'utf8')) : {};
const hash = (f) => createHash('md5').update(readFileSync(f)).digest('hex');
const keys = ['earnest', 'runner', ...JOBS.map((j) => j.key).filter((k) => k !== 'runner')];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const files = readdirSync(RAW);
let ready = 0, redo = 0, missing = 0;
const rows = keys.map((k) => {
  const vs = files.filter((f) => f.startsWith(k + '-v') && f.endsWith('.png')).sort((a, b) => parseInt(a.slice(k.length + 2)) - parseInt(b.slice(k.length + 2)));
  const sel = join(SEL, k + '.png'), sh = existsSync(sel) ? hash(sel) : '';
  const m = marks[k] || {};
  if (!vs.length) missing++; else if (m.redo) redo++; else ready++;
  const cells = vs.map((f) => {
    const picked = sh && hash(join(RAW, f)) === sh;
    return `<figure class="${picked ? 'pick' : ''}"><a href="${f}" target="_blank"><img src="${f}" loading="lazy" alt=""></a><figcaption>${esc(f)}${picked ? ' · <b>выбран</b>' : ''}</figcaption></figure>`;
  }).join('');
  const st = !vs.length ? '<span class="miss">нет</span>' : m.redo ? `<span class="redo">переделать: ${esc(m.redo)}</span>` : '<span class="ok">готово</span>';
  return `<section id="${k}"><h2>${esc(k)} ${st}</h2>${m.note ? `<p>${esc(m.note)}</p>` : ''}<div class="row">${cells || '<i>не сгенерировано</i>'}</div></section>`;
}).join('\n');
writeFileSync(join(RAW, 'review.html'), `<!doctype html><meta charset="utf-8"><title>Арт ивента — галерея</title>
<style>body{background:#100e0e;color:#f7e9d5;font:15px system-ui;margin:20px}h1{margin:0 0 6px}h2{font-size:16px;margin:22px 0 8px}
.row{display:flex;gap:12px;flex-wrap:wrap}figure{margin:0;padding:6px;border:2px solid #333;background:#1a1716;max-width:360px}
figure.pick{border-color:#97da79}img{display:block;max-width:340px;max-height:300px;background:repeating-conic-gradient(#2a2624 0 25%,#1f1b1a 0 50%) 0 0/16px 16px}
figcaption{font-size:12px;opacity:.8;margin-top:4px}.ok{color:#97da79}.redo{color:#dd6638}.miss{color:#888}p{opacity:.75;margin:0 0 6px}</style>
<h1>«Под Проклятым Яблоком» — все варианты по порядку истории</h1>
<p>Готово ${ready} · переделать ${redo} · нет ${missing}. Зелёная рамка — выбранный вариант (он и идёт на сайт). Обновлено ${new Date().toLocaleString('ru-RU')}.</p>
${rows}`);
console.log(`review.html: готово ${ready}, переделать ${redo}, нет ${missing}`);
