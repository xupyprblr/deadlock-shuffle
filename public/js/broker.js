// Лаборатория: 67 новогодних предметов The Broker. Доска как в игре: уровни по времени, три категории.
// Данные — data/broker.json (собирает scripts/broker.mjs). Карточка предмета — в оформлении игровой подсказки.
import { initAnalytics, track } from './analytics.js';
import { markDev } from './env.js';
import { getLang, setLang } from './lang.js';

const LANG = getLang();
const EN = LANG === 'en';
const L = (ru, en) => (EN ? en : ru);
const root = document.getElementById('broker');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const src = (p) => '../' + p;

const CATS = [['weapon', L('Оружие', 'Weapon')], ['spirit', L('Спиритизм', 'Spirit')], ['vitality', L('Живучесть', 'Vitality')]];
const TIERS = [[1, '7:00'], [2, '14:00'], [3, '21:00'], [4, '28:00']];
const FLAGS = {
  one: L('Предлагают только одному игроку в команде.', 'Offered to only one player per team.'),
  trailing: L('Предлагают только отстающей команде.', 'Offered only to the trailing team.'),
  nobrawl: L('Нет в Street Brawl.', 'Not available in Street Brawl.'),
};
const NEWS = 'https://store.steampowered.com/news/app/1422450/view/675140507765047883';

let D = null;
const byId = new Map();
const COST = [0, 800, 1600, 3200, 6400];
const nameOf = (it) => (EN ? it.en : it.ru);
// переносы в длинных словах, чтобы они влезали в узкую плитку
const SHY = [['Рождествен', 'Рождест|вен'], ['Наэлектризованный', 'Наэлек|тризо|ванный'], ['Перемирие', 'Пере|мирие'], ['Отправителю', 'Отпра|вителю'], ['Подглядывать', 'Подгля|дывать'], ['Непослушных', 'Непос|лушных'], ['Новогодний', 'Ново|годний'], ['Полуночных', 'Полу|ночных'], ['Нынешнего', 'Нынеш|него'], ['Пряничный', 'Прянич|ный'], ['Заморозки', 'Замо|розки'], ['Мастерская', 'Мастер|ская'], ['Сюрпризом', 'Сюр|призом'], ['Крампуса', 'Крам|пуса'], ['Бубенчик', 'Бубен|чик'], ['Щелкунчик', 'Щелкун|чик'], ['Согревалка', 'Согре|валка'], ['Krampusnacht', 'Krampus|nacht'], ['Gingerbread', 'Ginger|bread']];
const shy = (n) => SHY.reduce((t, [w, h]) => t.replace(new RegExp(w, 'i'), (m) => { let k = 0; return [...h].map((c) => (c === '|' ? '\u00ad' : m[k++])).join(''); }), n);

// ---------- карточка как в игре ----------
// белые иконки игра красит под смысл, цветные (…_color) показываем как есть
const TINT = { fire_rate: 'o', melee: 'o', move_speed: 'g', heal: 'g', health: 'g', health_regen: 'g', armor_alt: 'g', icon_soul: 'm', spirit: 'p' };
const iconName = (p) => p.split('/').pop().replace(/\.\w+$/, '');
function icon(p) {
  if (!p) return '';
  const n = iconName(p);
  if (/_color$/.test(n) || !p.endsWith('.svg')) return `<img class="gi" src="${esc(src(p))}" alt="">`;
  const u = `url('${esc(src(p))}')`;
  return `<i class="gi gm ${TINT[n] || ''}" style="-webkit-mask-image:${u};mask-image:${u}" aria-hidden="true"></i>`;
}
// **…** — выделение, ~~…~~ — серый курсив, [[Ключ|слова]] — термин с иконкой
const rich = (s) => esc(s)
  .replace(/\[\[(\w+)\|(.+?)\]\]/g, (_, k, w) => {
    const i = w.lastIndexOf(' ') < 0 ? w.length : w.indexOf(' '); // иконка не отрывается от первого слова
    return `<b class="gt${/^Bonus(Weapon|Spirit)Damage$/.test(k) ? ' ' + k : ''}"><span class="nb">${icon(D.terms[k])}${w.slice(0, i)}</span>${w.slice(i)}</b>`;
  })
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/~~([\s\S]+?)~~/g, '<em>$1</em>')
  .replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>');
// «+25%» → знак и единица серые, число яркое
function val(v) {
  const m = /^([+-]?)([\d.,]+)([\s\S]*)$/.exec(v);
  return m ? `<span class="g-v"><u>${m[1].replace('-', '−')}</u>${m[2]}<u>${esc(m[3])}</u></span>` : `<span class="g-v">${esc(v)}</span>`;
}
const LABEL = { heal: 'g', health_regen: 'g', damage_bullet_color: 'o', damage_magic_color: 'p' };
function cardFor(id) {
  const it = byId.get(id), tip = D.tips[LANG][id];
  const ic = (k) => (k >= 0 ? D.icons[k] : '');
  const cond = (c) => (typeof c === 'string' ? ` <small>${esc(c)}</small>` : '');
  const big = ([k, v, l, c]) => `<div class="g-big"><div>${icon(ic(k))}${val(v)}</div><span class="${LABEL[iconName(ic(k))] || ''}">${esc(l)}${cond(c)}</span></div>`;
  const small = ([, v, l, c]) => `<span class="g-sm">${val(v)} ${esc(l)}${cond(c)}</span>`;
  const secs = tip.sections.map((s) => {
    const n = s.big.length;
    const cols = n === 4 ? 2 : Math.min(n, 3);
    const vals = `${n ? `<div class="g-bigs n${cols}">${s.big.map(big).join('')}</div>` : ''}${s.small.length ? `<div class="g-smalls">${s.small.map(small).join('')}</div>` : ''}`;
    return `<div class="g-h ${s.type}"><span>${s.type === 'active' ? L('Активное', 'Active') : L('Пассивное', 'Passive')}</span>${s.cd ? `<span class="g-cd">${icon(ic(s.cd[0]))}${val(s.cd[1])}</span>` : ''}</div>
      ${s.text ? `<div class="g-text"><p>${rich(s.text)}</p></div>` : ''}
      ${vals ? `<div class="g-vals${n === 1 && s.small.length && s.small.length < 4 ? ' side' : ''}">${vals}</div>` : ''}`;
  }).join('');
  return `<div class="gcard ${esc(it.cat)}">
    <div class="g-head"><div class="g-title">${esc(nameOf(it))}</div>
      <div class="g-cost"><b>${icon('icons/icons/hud/icons/icon_soul.svg')}${COST[it.tier]}</b>${EN ? '' : `<span>${esc(it.en)}</span>`}</div></div>
    <div class="g-body">
      <div class="g-pen"><img src="../icons/images/shop/corrupted_items/corrupted_negative_arrow1.webp" alt="" width="20" height="18"><span>${L('Случайный минус', 'Random penalty')}</span><strong>${L('Случайное значение!', 'Randomized!')}</strong></div>
      ${tip.innate.length ? `<div class="g-innate">${tip.innate.map(([, v, l]) => `<div>${val(v)} ${esc(l)}</div>`).join('')}</div>` : ''}
      ${secs}
      ${it.flags.length ? `<div class="g-notes">${it.flags.map((f) => `<div>${esc(FLAGS[f] || '')}</div>`).join('')}</div>` : ''}
    </div>
  </div>`;
}

// Случайный минус: что может выпасть на каждом уровне
function penalties() {
  const num = (v, u) => (v ? `−${String(Math.abs(v)).replace('.', EN ? '.' : ',')}${u}` : '');
  return `<section class="bk-pen">
    <h2>${L('Случайный минус', 'Random penalty')}</h2>
    <p>${L('Каждый подарок снижает одну характеристику. Какую именно, решает случай, а размер зависит от уровня предмета.', 'Every gift lowers one stat. Which one is random, and the size depends on the item’s tier.')}</p>
    <div class="bk-pen-t"><table><thead><tr><th></th>${TIERS.map(([t]) => `<th>${L('Ур.', 'Tier')} ${t}</th>`).join('')}</tr></thead>
    <tbody>${D.penalties.map((p) => { const [u, l] = p[LANG]; return `<tr><th>${esc(l)}</th>${p.v.map((v) => `<td>${num(v, esc(u))}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
  </section>`;
}

function render() {
  // текст для поиска: оба названия и описание
  const text = (it) => [it.en, it.ru, ...D.tips[LANG][it.id].sections.map((s) => s.text)].join(' ').replace(/\[\[\w+\||\]\]|\*\*|~~/g, '').toLowerCase();
  const tile = (it) => `<button type="button" class="bk-item${it.active ? ' act' : ''}" data-id="${it.id}" data-q="${esc(text(it))}">
      <span class="bk-pic"><img src="${esc(src(it.icon))}" alt="" width="64" height="64"${it.tier > 2 ? ' loading="lazy"' : ''}></span>
      <span class="bk-name">${esc(shy(nameOf(it)))}</span></button>`;
  root.innerHTML = `
    <div class="bk-top">
      <div>
        <h1 class="lab-title">${L('Новогодние <mark>предметы</mark>', 'Holiday <mark>items</mark>')}</h1>
        <p class="bk-lead">${L(
    `The Broker бесплатно раздаёт подарки: на 7-й, 14-й, 21-й и 28-й минуте он предлагает три предмета, забрать можно один. Они лежат в четырёх отдельных слотах, и у каждого есть случайный минус. <a href="${NEWS}" target="_blank" rel="noopener">Новость Valve</a>`,
    `The Broker hands out free gifts: at 7, 14, 21 and 28 minutes he offers three items and you pick one. They go into four separate slots, and each has a random penalty. <a href="${NEWS}" target="_blank" rel="noopener">Valve’s post</a>`)}</p>
      </div>
      <input type="search" id="bk-q" class="bk-search" autocomplete="off" placeholder="${L('Название или эффект', 'Name or effect')}" aria-label="${L('Поиск предмета', 'Search items')}">
    </div>
    <div class="bk-board">
      <div class="bk-cats" aria-hidden="true">${CATS.map(([c, n]) => `<div class="bk-cat ${c}">${n}</div>`).join('')}</div>
      ${TIERS.map(([t, time]) => `<section class="bk-tier" data-tier="${t}">
        <h2>${L('Уровень', 'Tier')} ${t} <span>${time}</span></h2>
        <div class="bk-cols">${CATS.map(([c, n]) => `<div class="bk-col ${c}"><h3>${n}</h3><div class="bk-grid">${D.items.filter((i) => i.tier === t && i.cat === c).sort((x, y) => nameOf(x).localeCompare(nameOf(y), LANG)).map(tile).join('')}</div></div>`).join('')}</div>
      </section>`).join('')}
      <p class="bk-none" hidden>${L('Ничего не нашлось. Попробуй другое слово.', 'Nothing found. Try another word.')}</p>
    </div>
    <p class="lab-legend">${L('Круглая картинка: предмет активный, его надо нажимать. Квадратная: работает сам.', 'Round picture: active item, you have to press it. Square: works on its own.')}</p>
    ${penalties()}`;
}

// ---------- поиск ----------
let qTimer = 0;
root.addEventListener('input', (e) => {
  if (e.target.id !== 'bk-q') return;
  const words = e.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  hideTip();
  let shown = 0;
  for (const b of root.querySelectorAll('.bk-item')) { b.hidden = !words.every((w) => b.dataset.q.includes(w)); if (!b.hidden) shown++; }
  for (const el of root.querySelectorAll('.bk-col, .bk-tier')) el.classList.toggle('empty', !el.querySelector('.bk-item:not([hidden])'));
  root.querySelector('.bk-none').hidden = shown > 0;
  clearTimeout(qTimer);
  if (words.length) qTimer = setTimeout(() => track('broker_search', { found: shown }), 1200);
});

// ---------- карточка: на компьютере рядом с предметом, на телефоне снизу ----------
const isTouch = () => matchMedia('(hover: none), (pointer: coarse)').matches;
let tipEl = null;
function showTip(b) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip-float'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
  tipEl.innerHTML = cardFor(+b.dataset.id);
  tipEl.classList.add('show');
  const r = b.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, gap = 10;
  let x = r.right + gap;
  if (x + w > innerWidth - 8) x = r.left - gap - w;
  if (x < 8) x = Math.max(8, Math.min(innerWidth - w - 8, r.left));
  const y = Math.max(8, Math.min(r.top, innerHeight - h - 8));
  tipEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}
function hideTip() { if (tipEl) tipEl.classList.remove('show'); }
let opener = null;
function openSheet(b) {
  closeSheet();
  opener = b;
  const el = document.createElement('div');
  el.className = 'tip-sheet'; el.id = 'tip-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', nameOf(byId.get(+b.dataset.id)));
  el.innerHTML = `<div class="tip-sheet-in">${cardFor(+b.dataset.id)}<div class="tip-sheet-btns"><button type="button" class="btn" data-close>${L('Закрыть', 'Close')}</button></div></div>`;
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) closeSheet(); });
  document.body.appendChild(el);
  document.body.classList.add('noscroll');
  el.querySelector('[data-close]').focus({ preventScroll: true });
}
function closeSheet() {
  const el = document.getElementById('tip-sheet');
  if (!el) return;
  el.remove(); document.body.classList.remove('noscroll');
  if (opener) opener.focus({ preventScroll: true });
  hideTip();
}
const itemOf = (e) => e.target.closest && e.target.closest('.bk-item');
root.addEventListener('mouseover', (e) => { const b = itemOf(e); if (b && !isTouch()) showTip(b); });
root.addEventListener('mouseout', (e) => { const b = itemOf(e); if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) hideTip(); });
root.addEventListener('focusin', (e) => { const b = itemOf(e); if (b && !isTouch()) showTip(b); });
root.addEventListener('focusout', (e) => { if (itemOf(e)) hideTip(); });
root.addEventListener('click', (e) => { const b = itemOf(e); if (b && isTouch()) { openSheet(b); track('broker_item', { item: byId.get(+b.dataset.id).en }); } });
addEventListener('scroll', hideTip, { passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSheet(); hideTip(); } });

// ---------- язык и старт ----------
function localizeStatic() {
  document.documentElement.lang = LANG;
  document.title = L('Новогодние предметы — RANDOMLOCK', 'Holiday items — RANDOMLOCK');
  if (EN) for (const el of document.querySelectorAll('[data-en]')) el.innerHTML = el.dataset.en;
  for (const el of document.querySelectorAll('[data-en-label]')) el.setAttribute('aria-label', EN ? el.dataset.enLabel : el.dataset.ruLabel);
  const side = document.querySelector('.top-side');
  side.insertAdjacentHTML('beforeend', `<div class="top-meta lab-meta"><span class="seg lab-lang" role="group" aria-label="Language">${['ru', 'en'].map((l) => `<button type="button" data-lang="${l}" aria-pressed="${LANG === l}">${l.toUpperCase()}</button>`).join('')}</span></div>`);
  document.addEventListener('DOMContentLoaded', () => { const ts = side.querySelector('.theme-slot'), m = side.querySelector('.lab-meta'); if (ts && m) m.appendChild(ts); });
  side.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]');
    if (!b || b.dataset.lang === LANG) return;
    setLang(b.dataset.lang);
    location.reload();
  });
}
(async function boot() {
  localizeStatic();
  markDev();
  initAnalytics('broker');
  try {
    const r = await fetch('../data/broker.json');
    if (!r.ok) throw new Error(r.status);
    D = await r.json();
  } catch {
    root.innerHTML = `<p class="lab-error">${L('Не удалось загрузить предметы. Обнови страницу.', 'Could not load the items. Reload the page.')}</p>`;
    return;
  }
  for (const i of D.items) byId.set(i.id, i);
  render();
})();
