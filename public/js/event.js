// Страница ивента (/event/): карта этапов, выбор героя, сборка, проверка матчей, дары, мини-новелла.
// Правила и тексты — events/ (общие с сервером), прогресс — api/. Арт — events/under-the-apple.art.js, пока его нет — заглушки.
// ?demo — посмотреть ивент без сервера и Steam: матчи засчитываются кнопками, прогресс живёт в браузере (только dev и localhost).
import { NS, markDev } from './env.js';
import { getLang, setLang } from './lang.js';
import { initAnalytics } from './analytics.js';
import { apiOn, api, signInButton, mountAccount, finishSignIn, markOnce } from './account.js';
import { EVENTS, CURRENT_EVENT } from './events/index.js';
import { ART } from './events/under-the-apple.art.js';
import * as E from './events/engine.js';

const LANG = getLang(), EN = LANG === 'en';
const L = (ru, en) => (EN ? en : ru);
const T = (o) => (o ? (EN ? o.en : o.ru) : '');
const ev = EVENTS[CURRENT_EVENT];
const DEMO = /[?&]demo(&|=|$)/.test(location.search);
const root = document.getElementById('event');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (Number.isFinite(+v) ? Math.trunc(+v) : 0);
const when = (ms) => new Date(ms).toLocaleString(EN ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const get = (k, d) => { try { const v = localStorage.getItem(NS + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch {} };

let heroes = new Map();
let srv = null; // ответ сервера: { open, user, state, bonus, recent, takes, feedback, sides }
let problem = ''; // offline — сервер не отвечает
let shown = 0; // какой этап открыт на экране
let changing = false; // нажали «Сменить» — снова показать варианты
let busy = false, status = '';

// ---------- картинки ----------
const art = (key) => (ART[key] ? '../' + ART[key] : '');
const DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c4 5.6 6.2 9 6.2 12.2A6.2 6.2 0 0 1 12 20.6a6.2 6.2 0 0 1-6.2-6.4C5.8 11 8 7.6 12 2z" fill="currentColor"/></svg>';
// урна как в игре: высокая ваза с плоской крышкой, без ручек и лица, на тонких ножках
const URN = '<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M22 9c0-3 4-5 10-5s10 2 10 5l-3 5c6 2 9 6 9 12 0 8-5 15-7 23H23c-2-8-7-15-7-23 0-6 3-10 9-12z"/><path d="M22 9h20M17 22h30M22 43h20M26 22c0 5 4 5 4 10s-4 6-4 11M38 22c0 5-4 5-4 10s4 6 4 11M25 49l-2 6 2 5h-5M39 49l2 6-2 5h5"/></svg>';
const meetKey = (s, o) => `meet-${s.id}-${o.key}`; // кадр встречи со спутником; у сторон финала его нет
// место или кадр: картинка либо заглушка «люк» с номером
function scene(key, label, cls = '') {
  const src = art(key);
  return src ? `<div class="ev-scene ${cls}"><img src="${esc(src)}" alt="${esc(label)}" loading="lazy"></div>`
    : `<div class="ev-scene ev-ph ${cls}" role="img" aria-label="${esc(label)}"><i></i><span>${DROP}</span></div>`;
}
const icon = (key, fallback) => (art(key) ? `<img src="${esc(art(key))}" alt="">` : fallback);
const urnSays = (text, mood = 'earnest') => `<blockquote class="ev-urn"><span class="ev-urn-pic">${icon(ART[mood] ? mood : 'earnest', URN)}</span><p>${esc(text)}</p></blockquote>`;
const starRow = (n) => `<span class="ev-stars" aria-label="${n} ${L('из 3 звёзд', 'of 3 stars')}">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`;

// ---------- данные ----------
const view = () => E.viewOf(ev, srv && srv.state, (srv && srv.bonus) || 0);

async function load() {
  if (DEMO) { srv = demoLoad(); problem = ''; return; }
  try { srv = await api('GET', `/event/${ev.id}`); problem = ''; } catch { if (!srv) problem = 'offline'; }
}
async function act(path, body) {
  if (DEMO) return demoAct(path, body);
  return api('POST', `/event/${ev.id}/${path}`, body);
}
const ERR = {
  offline: L('Сервер не отвечает. Попробуй позже', 'The server is not responding. Try later'),
  upstream: L('Deadlock API сейчас не отвечает. Попробуй через 5 минут', 'Deadlock API is not responding. Try again in 5 minutes'),
  protected: L('Ты скрыл свои матчи в Deadlock API, поэтому сайт их не видит. Открыть их можно на deadlock-api.com', 'You have hidden your matches in Deadlock API, so the site cannot see them. You can unhide them at deadlock-api.com'),
  blocked: L('Deadlock API временно не пускает наш сервер. Матчи не пропадут, проверим позже', 'Deadlock API is temporarily refusing our server. Your matches are safe, we will check later'),
  wait: L('Проверять можно раз в 5 минут', 'You can check once every 5 minutes'),
  closed: L('Ивент сейчас закрыт', 'The event is closed right now'),
};
const errText = (e) => ERR[e.code] || L('Не получилось. Обнови страницу и попробуй ещё раз', 'That did not work. Refresh the page and try again');

// ---------- демо ----------
const DEMO_KEY = 'ev:demo:' + ev.id;
function demoLoad() {
  const d = get(DEMO_KEY, null) || { state: null, n: 1 };
  return { demo: d, open: true, user: { nick: 'Demo', synced: 0, nextSync: 0 }, state: d.state, bonus: 0, recent: [], takes: [], feedback: [], sides: [{ side: 'king', n: 3 }, { side: 'mother', n: 5 }] };
}
const demoSave = (state) => { const d = srv.demo; d.state = state; d.n++; set(DEMO_KEY, d); };
function demoAct(path, b) {
  const s = srv.state;
  if (path === 'choose') demoSave(E.choose(ev, s, b.stage, b.option, Date.now()));
  if (path === 'claim') demoSave(E.claim(ev, s, b.reward, view().points));
}
function demoMatch(stars) {
  const v = view(), cur = v.current, p = cur && srv.state && srv.state.stages[cur.id];
  if (!p) { say(L('Сначала выбери героя', 'Pick a hero first')); return; }
  const opt = E.optionOf(cur, p.option), t = p.chosenAt + 1000;
  const r = E.applyMatches(ev, srv.state, [{ id: 'demo' + srv.demo.n, hero: opt.heroes ? opt.heroes[0] : 1, team: opt.team ?? 0, start: t, takenAt: t, counted: true, win: stars > 1, full: stars > 2 }]);
  if (!r.credited.length) { say(L('В финале нужна победа', 'The finale needs a win')); return; }
  demoSave(r.state);
}

// ---------- отрисовка ----------
let sayT;
function say(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(sayT); sayT = setTimeout(() => el.classList.remove('show'), 4200);
}

function timeLine() {
  const now = Date.now();
  if (ev.start && now < Date.parse(ev.start)) return L('Начало: ', 'Starts: ') + when(Date.parse(ev.start));
  if (!ev.end) return L('Закрытый тест', 'Closed test');
  const left = Date.parse(ev.end) - now;
  if (left <= 0) return L('Ивент завершён', 'The event is over');
  const h = Math.floor(left / 3600e3);
  return h >= 24 ? L(`Осталось ${Math.floor(h / 24)} д ${h % 24} ч`, `${Math.floor(h / 24)}d ${h % 24}h left`) : L(`Осталось ${h} ч`, `${h}h left`);
}

function heroBlock(v) {
  const bg = art('hero'), small = art('hero-mobile');
  return `<section class="ev-hero ${bg ? 'has-art' : 'ev-ph'}">
    ${bg ? `<picture>${small ? `<source media="(max-width: 640px)" srcset="${esc(small)}">` : ''}<img src="${esc(bg)}" alt=""></picture>` : '<i></i>'}
    <div class="ev-hero-txt">
      <span class="tag">${esc(timeLine())}</span>
      <h1>${esc(T(ev.title))}</h1>
      <p>${esc(T(ev.lead))}</p>
      <div class="ev-hero-act">
        ${srv && srv.user ? `<span class="ev-score">${icon('spring', DROP)}<span>${esc(T(ev.currency))}</span> <b>${v.points}</b></span><span class="ev-score"><i>★</i><b>${v.stars}</b> <span>${L('из', 'of')} ${ev.stages.length * 3}</span></span>`
          : problem ? '' : `<div class="acc">${signInButton(LANG)}</div>`}
        <button class="btn" data-ev="story"><span>${L('Читать историю', 'Read the story')}</span></button>
      </div>
      ${problem ? `<p class="ev-warn">${L('Сервер ивента пока не отвечает, поэтому войти и играть нельзя. Историю и этапы можно посмотреть.', 'The event server is not responding yet, so you cannot sign in and play. You can still look through the story and the stages.')} <a href="?demo">${L('Открыть демо', 'Open the demo')}</a></p>` : ''}
    </div>
  </section>`;
}

function mapBlock(v) {
  const bg = art('map');
  return `<nav class="ev-map" aria-label="${L('Этапы', 'Stages')}"${bg ? ` style="background-image:url('${esc(bg)}')"` : ''}>
    <ol>${v.stages.map(({ stage: s, prog, status: st }) => `<li class="${st}">
      <button data-ev="stage" data-id="${s.id}" ${st === 'locked' && !peek() ? 'disabled' : ''} aria-current="${shown === s.id ? 'step' : 'false'}">
        <span class="ev-node">${st === 'locked' ? '' : s.id}</span>
        <span class="ev-map-t"><b>${st === 'locked' && !peek() ? L('Закрыто', 'Locked') : esc(T(s.title))}</b>${prog && prog.doneAt ? starRow(prog.stars) : `<small>${st === 'current' ? L('Ты здесь', 'You are here') : L(`Этап ${s.id}`, `Stage ${s.id}`)}</small>`}</span>
      </button></li>`).join('')}</ol>
  </nav>`;
}
const peek = () => !srv || !srv.user; // гость листает все этапы, игрок — только открытые

// портреты в API стоят на разной высоте: сдвиг кадра по вертикали, чтобы голова была по центру
const FOCUS = { 18: 8, 58: 52, 15: 20, 31: 34, 7: 22, 87: 4, 13: 14, 76: 24, 4: 14, 35: 40, 12: 34 };
function heroPics(o) {
  const list = o.heroes.map((id) => heroes.get(id)).filter(Boolean);
  if (list.length === 1) return `<img class="ev-opt-card" src="../${esc(list[0].card)}" alt="" loading="lazy" style="object-position:50% ${FOCUS[o.heroes[0]] ?? 15}%">`;
  return `<span class="ev-opt-fam${list.length > 9 ? ' many' : ''}">${list.map((h) => `<img src="../${esc(h.small)}" alt="${esc(h.name)}" title="${esc(h.name)}" loading="lazy">`).join('')}</span>`;
}
// на ком играть: карточка выбора и шаги; у сторон финала герой любой
const heroNames = (o) => o.heroes.map((id) => (heroes.get(id) || {}).name).filter(Boolean).join(', ');
const heroNeed = (o) => (!o.heroes ? L('Любой герой', 'Any hero') : o.heroes.length > 1 ? L(`Любой из этих ${o.heroes.length} героев`, `Any of these ${o.heroes.length} heroes`) : L('Играешь на этом герое', 'You play this hero'));
const pickedLine = (o) => (o.team !== undefined ? L('Ты присягнул: ', 'Sworn to: ') : o.heroes.length > 1 ? L('Играешь за любого из группы: ', 'You play anyone from: ') : L('Играешь на герое: ', 'You play: '));
const optTitle = (o) => (o.title ? T(o.title) : (heroes.get(o.heroes[0]) || {}).name || o.key);

function options(s, prog) {
  const can = srv && srv.user && srv.open && !(prog && prog.doneAt);
  return `<div class="ev-opts n${s.options.length}">${s.options.map((o) => `<article class="ev-opt ${prog && prog.option === o.key ? 'on' : ''} ${o.key}">
    <div class="ev-opt-pic">${o.heroes ? heroPics(o) : art(o.art) ? `<img class="ev-opt-card" src="${esc(art(o.art))}" alt="">` : `<span class="ev-side-ph ${o.key}"></span>`}</div>
    <span class="ev-need">${esc(heroNeed(o))}</span>
    <h3>${o.family && art('family-' + o.family) ? `<img class="ev-crest" src="${esc(art('family-' + o.family))}" alt="">` : ''}${esc(optTitle(o))}</h3><p>${esc(T(o.why))}</p>
    ${can ? `<button class="btn" data-ev="choose" data-k="${esc(o.key)}"><span>${o.team !== undefined ? L('Присягнуть', 'Swear allegiance') : o.heroes.length > 1 ? L('Выбрать группу', 'Pick this group') : L('Выбрать героя', 'Pick this hero')}</span></button>` : ''}
  </article>`).join('')}</div>`;
}

const WHY = {
  hero: L('не тот герой', 'wrong hero'), early: L('без сборки, забранной после выбора героя', 'no build taken after picking the hero'), build: L('мало предметов из сборки', 'too few items from the build'),
  side: L('другая сторона', 'the other side'), loss: L('в финале нужна победа', 'the finale needs a win'),
};
const isBool = (m) => ({ ...m, win: !!m.win, counted: !!m.counted });
function matchLine(s, prog, m) {
  const h = heroes.get(m.hero);
  const why = m.state === 'wait' ? L('ждём покупки из API, обычно до нескольких часов', 'waiting for purchases from the API, usually up to a few hours')
    : m.state === 'lost' ? L('данных о покупках нет', 'no purchase data') : WHY[E.whyNot(s, prog, isBool(m))] || '';
  return `<li><b>${esc(h ? h.name : m.hero)}</b> <span>${m.win ? L('победа', 'win') : L('поражение', 'loss')}, ${when(m.start)}${m.hit != null ? `, ${num(m.hit)}/${num(m.total)}` : ''}</span><em>${esc(why)}</em></li>`;
}

function playBlock(s, prog) {
  const o = E.optionOf(s, prog.option), pool = o.heroes ? '?pool=' + o.heroes.join(',') : '';
  const wait = Math.max(0, (srv.user.nextSync || 0) - Date.now());
  const takes = srv.takes || [];
  const meet = meetKey(s, o);
  return `<div class="ev-play">
    ${art(meet) ? scene(meet, optTitle(o), 'comic') : ''}
    <p class="ev-mate">${pickedLine(o)}<b>${esc(optTitle(o))}</b> <button class="ev-link" data-ev="change">${L('Сменить', 'Change')}</button></p>
    <ol class="ev-steps">
      <li><b>${L('Возьми сборку на сайте', 'Take a build on the site')}</b><span>${L('Крути, пока не понравится, и нажми «Скопировать в игру».', 'Spin until you like it and press “Copy to game”.')}</span>
        <div class="ev-btns"><a class="btn btn-game" data-mark="event_to_random" href="../${pool}"><span>${L('Рандом', 'Randomizer')}</span></a><a class="btn" data-mark="event_to_casino" href="../slots.html${pool}"><span>${L('Казино билдов', 'Build Casino')}</span></a></div>
        ${takes.length ? `<small>${L('Забрал: ', 'Taken: ')}${takes.map((t) => `${esc((heroes.get(t.hero) || {}).name || t.hero)} (${when(t.at)})`).join(', ')}</small>` : ''}</li>
      <li><b>${s.final ? L('Сыграй её в Deadlock', 'Play it in Deadlock') : o.heroes.length > 1 ? L('Сыграй матч на герое из группы', 'Play a match as a hero from the group') : L('Сыграй матч на ', 'Play a match as ') + esc(optTitle(o))}</b>${o.heroes && o.heroes.length > 1 ? `<span>${L('Подойдёт любой: ', 'Anyone counts: ')}${esc(heroNames(o))}.</span>` : ''}<span>${s.final ? L('Нужна победа за выбранную сторону. Сторону матча выбирает игра, так что может понадобиться не один матч.', 'You need a win on the side you chose. The game picks your side, so it may take more than one match.') : L('Купи хотя бы 6 предметов из сборки. ★ за матч, ещё ★ за победу и ещё ★ за весь затар.', 'Buy at least 6 items of the build. ★ for the match, one more ★ for a win and one more ★ for the full build.')}</span></li>
      <li><b>${L('Проверь матчи', 'Check your matches')}</b><span>${L('Матч появляется через несколько часов. Сайт проверяет сам, кнопка нужна, если не терпится.', 'A match shows up in a few hours. The site checks on its own; the button is for the impatient.')}</span>
        <div class="ev-btns"><button class="btn" data-ev="sync" ${busy || wait || DEMO ? 'disabled' : ''}><span>${busy ? L('Проверяю…', 'Checking…') : wait ? L(`Можно через ${Math.ceil(wait / 60e3)} мин`, `In ${Math.ceil(wait / 60e3)} min`) : L('Проверить матчи', 'Check matches')}</span></button></div>
        <small role="status">${esc(status || (srv.user.synced ? L('Последняя проверка: ', 'Last check: ') + when(srv.user.synced) : ''))}</small>
        ${(srv.recent || []).length ? `<ul class="ev-matches">${srv.recent.map((m) => matchLine(s, prog, m)).join('')}</ul>` : ''}</li>
    </ol>
  </div>`;
}

function feedbackBlock(stage) {
  if (DEMO || !srv || !srv.user) return '';
  const had = (srv.feedback || []).find((f) => f.stage === stage);
  if (had) return `<p class="ev-thanks">${L('Отзыв записан, спасибо.', 'Feedback saved, thank you.')}</p>`;
  return `<form class="ev-fb" data-stage="${stage}"><b>${stage ? L('Как тебе этап?', 'How was this stage?') : L('Как тебе ивент целиком?', 'How was the event overall?')}</b>
    <span class="ev-rate">${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="r" value="${n}" required><span>${n}</span></label>`).join('')}</span>
    <textarea name="t" maxlength="500" rows="2" placeholder="${L('Что понравилось, что сломалось, что непонятно', 'What worked, what broke, what was unclear')}"></textarea>
    <button class="btn"><span>${L('Отправить', 'Send')}</span></button></form>`;
}

function stageBlock(v) {
  const it = v.stages.find((x) => x.stage.id === shown) || v.stages[0];
  const { stage: s, prog, status: st } = it;
  const done = st === 'done';
  const o = prog && E.optionOf(s, prog.option);
  return `<section class="ev-stage" id="ev-stage">
    ${scene(s.art, T(s.title))}
    <header><span class="eyebrow">${s.final ? L('Финал', 'Finale') : L(`Этап ${s.id} из ${ev.stages.length}`, `Stage ${s.id} of ${ev.stages.length}`)}</span><h2>${esc(T(s.title))}</h2>${done ? starRow(prog.stars) : ''}</header>
    <p class="ev-text">${esc(T(s.intro))}</p>
    ${urnSays(T(s.urn), s.mood)}
    ${done ? `<div class="ev-done"><p>${pickedLine(o)}<b>${esc(optTitle(o))}</b> · ${esc(T(ev.currency))}: +${ev.starPoints[prog.stars]}</p>${art('outro-' + s.id) ? scene('outro-' + s.id, T(s.title), 'comic') : ''}<p class="ev-text">${esc(T(s.outro))}</p>${feedbackBlock(s.id)}
        ${v.current ? `<button class="btn btn-game" data-ev="stage" data-id="${v.current.id}"><span>${L('Дальше: ', 'Next: ')}${esc(T(v.current.title))}</span></button>` : ''}</div>`
      : prog && !changing ? playBlock(s, prog)
      : `<h3 class="ev-ask">${s.final ? L('Кому присягнёшь?', 'Whom will you swear to?') : L('На ком сыграешь?', 'Who will you play?')}</h3><p class="ev-text">${s.final ? L('Герой любой, важна сторона: нужна победа за неё.', 'Any hero will do, the side matters: you need a win on it.') : L('Чтобы пройти этап, <b>сыграй в Deadlock матч на выбранном герое</b> со сборкой с сайта. Матчи на других героях не засчитаются.', 'To clear the stage, <b>play a Deadlock match as the hero you pick</b> with a build from the site. Matches on other heroes will not count.')}</p>${changing ? `<p class="ev-note">${L('После смены нужна новая сборка: прошлая уже не засчитается.', 'After a change you need a new build: the previous one will no longer count.')} <button class="ev-link" data-ev="keep">${L('Оставить как есть', 'Keep it as is')}</button></p>` : ''}${options(s, prog)}`}
  </section>`;
}

const KIND = { title: 'Aa', frame: '▢', badge: '◉', plate: '▭', egg: '✦' };
function trackBlock(v) {
  const max = ev.track.at(-1).at;
  return `<section class="ev-track"><h2>${L('Дары', 'Boons')}</h2>
    <p class="ev-note">${L(`Награды за роднички, только на сайте: рамки, титулы, табло. За каждую новую сборку, забранную в игру, ещё +${ev.bonus.points}, до ${ev.bonus.daily} в день.`, `Rewards for springs, on the site only: frames, titles, plates. Each new build you take adds +${ev.bonus.points}, up to ${ev.bonus.daily} a day.`)}</p>
    <div class="ev-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.min(max, v.points)}"><i style="width:${Math.min(100, (v.points / max) * 100)}%"></i></div>
    <ol>${v.track.map((r) => `<li class="${r.status}"><span class="ev-rew">${icon('reward-' + r.id, KIND[r.kind] || '')}</span><b>${r.at}</b><span>${esc(T(r.name))}</span>${r.status === 'ready' ? `<button class="btn btn-mini btn-game" data-ev="claim" data-id="${esc(r.id)}"><span>${L('Забрать', 'Claim')}</span></button>` : r.status === 'claimed' ? `<small>${L('Получено', 'Claimed')}</small>` : ''}</li>`).join('')}</ol></section>`;
}

function sidesBlock(v) {
  if (!v.finished) return '';
  const n = (k) => num(((srv.sides || []).find((x) => x.side === k) || {}).n);
  const last = ev.stages.at(-1);
  return `<section class="ev-sides"><h2>${L('Счёт сторон', 'The two sides')}</h2><div>${last.options.map((o) => `<p class="${o.key} ${v.side === o.key ? 'on' : ''}"><span>${icon('crest-' + o.key, '')}</span><b>${n(o.key)}</b> ${esc(T(o.title))}</p>`).join('')}</div>${feedbackBlock(0)}</section>`;
}

const demoBar = () => (DEMO ? `<div class="ev-demo"><b>${L('Демо без сервера', 'Demo without the server')}</b><span>${L('Засчитать матч:', 'Credit a match:')}</span>${[1, 2, 3].map((n) => `<button class="btn btn-mini" data-ev="demo" data-n="${n}"><span>${'★'.repeat(n)}</span></button>`).join('')}<button class="btn btn-mini" data-ev="demo" data-n="0"><span>${L('Начать заново', 'Start over')}</span></button><a href="./">${L('Выйти из демо', 'Leave the demo')}</a></div>` : '');

function render() {
  const v = view();
  if (!shown) shown = v.current ? v.current.id : ev.stages.length;
  root.innerHTML = `${demoBar()}${heroBlock(v)}<div class="ev-main">${mapBlock(v)}${stageBlock(v)}</div>${sidesBlock(v)}${trackBlock(v)}`;
}

// ---------- мини-новелла ----------
function frames(v) {
  const out = [...ev.prologue.map((f) => ({ art: f.art, who: T(f.who), text: T(f.text) }))];
  for (const { stage: s, prog, status: st } of v.stages) {
    if (st === 'locked') break;
    out.push({ art: s.comic, who: T(s.title), text: T(s.intro), urn: T(s.urn) });
    const o = prog && E.optionOf(s, prog.option);
    if (o && art(meetKey(s, o))) out.push({ art: meetKey(s, o), who: optTitle(o), text: T(o.why) });
    if (prog && prog.doneAt) out.push({ art: ART['outro-' + s.id] ? 'outro-' + s.id : s.art, who: T(s.title), text: T(s.outro) });
  }
  const end = v.finished && ev.epilogue[v.side];
  if (end) out.push({ art: end.art, who: T(end.who), text: T(end.text) });
  return out;
}
const SEEN = 'ev:seen:' + ev.id + (DEMO ? ':demo' : '');
let novel = null; // { list, i }
function openStory(from) {
  const list = frames(view());
  novel = { list, i: Math.max(0, Math.min(from ?? 0, list.length - 1)), back: document.activeElement };
  document.body.classList.add('noscroll');
  paintStory();
}
function paintStory() {
  let el = document.getElementById('novel');
  if (!el) { el = document.createElement('div'); el.id = 'novel'; el.className = 'ev-novel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', L('История ивента', 'Event story')); document.body.appendChild(el); }
  const { list, i } = novel, f = list[i];
  el.innerHTML = `<div class="ev-frame">${scene(f.art, f.who, 'comic')}
      <div class="ev-cap"><b>${esc(f.who)}</b><p>${esc(f.text)}</p>${f.urn ? `<p class="ev-cap-urn">Earnest: «${esc(f.urn)}»</p>` : ''}</div>
      <div class="ev-nav"><button class="btn" data-ev="prev" ${i ? '' : 'disabled'}><span>${L('Назад', 'Back')}</span></button><span>${i + 1} / ${list.length}</span><button class="btn btn-game" data-ev="next"><span>${i < list.length - 1 ? L('Дальше', 'Next') : L('Закрыть', 'Close')}</span></button></div>
    </div><button class="how-x" data-ev="close" aria-label="${L('Закрыть', 'Close')}">✕</button>`;
  el.querySelector('[data-ev="next"]').focus();
  set(SEEN, Math.max(get(SEEN, 0), i + 1));
}
function closeStory() {
  const el = document.getElementById('novel');
  if (!el) return;
  if (!DEMO) markOnce(novel.i >= novel.list.length - 1 ? 'event_story_end' : 'event_story_skip'); // дочитал или бросил
  set(SEEN, Math.max(get(SEEN, 0), novel.list.length)); // закрыл — новые кадры сами больше не открываются, пока не появятся следующие
  el.remove(); document.body.classList.remove('noscroll');
  if (novel.back && novel.back.isConnected) novel.back.focus();
  novel = null;
}
const stepStory = (d) => { if (!novel) return; if (novel.i + d >= novel.list.length) closeStory(); else if (novel.i + d >= 0) { novel.i += d; paintStory(); } };

// ---------- события ----------
async function run(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } catch (e) { say(errText(e)); }
  busy = false;
  await load(); render();
}

document.addEventListener('click', (e) => {
  const go = e.target.closest && e.target.closest('[data-mark]');
  if (go && !DEMO) markOnce(go.dataset.mark);
  const b = e.target.closest && e.target.closest('[data-ev]');
  if (!b) return;
  const a = b.dataset.ev;
  if (a === 'story') openStory(0);
  else if (a === 'next') stepStory(1);
  else if (a === 'prev') stepStory(-1);
  else if (a === 'close') closeStory();
  else if (a === 'stage') { shown = +b.dataset.id; changing = false; render(); document.getElementById('ev-stage').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  else if (a === 'change') { changing = true; render(); }
  else if (a === 'keep') { changing = false; render(); }
  else if (a === 'choose') run(async () => { await act('choose', { stage: shown, option: b.dataset.k }); changing = false; });
  else if (a === 'claim') run(() => act('claim', { reward: b.dataset.id }));
  else if (a === 'sync') run(async () => {
    status = ''; render();
    const r = await api('POST', '/sync');
    const c = r.credited.find((x) => x.event === ev.id);
    if (c) say(L(`Этап ${c.stage} пройден: ${'★'.repeat(c.stars)}`, `Stage ${c.stage} complete: ${'★'.repeat(c.stars)}`));
    else status = L(`Новых матчей: ${r.found}${r.waiting ? `, ждут данных: ${r.waiting}` : ''}`, `New matches: ${r.found}${r.waiting ? `, waiting for data: ${r.waiting}` : ''}`);
  });
  else if (a === 'demo') { if (+b.dataset.n) demoMatch(+b.dataset.n); else { set(DEMO_KEY, null); set(SEEN, 0); shown = 0; } srv = demoLoad(); render(); }
  else if (a === 'lang') { setLang(b.dataset.v); location.reload(); }
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('.ev-fb');
  if (!f) return;
  e.preventDefault();
  run(() => api('POST', `/event/${ev.id}/feedback`, { stage: +f.dataset.stage, rating: +new FormData(f).get('r'), text: f.t.value }));
});
document.addEventListener('keydown', (e) => {
  if (!novel) return;
  if (e.key === 'Escape') closeStory();
  else if (e.key === 'ArrowRight') stepStory(1);
  else if (e.key === 'ArrowLeft') stepStory(-1);
});

(async function boot() {
  if (!apiOn) { location.replace('../'); return; }
  document.documentElement.lang = LANG;
  document.title = `${T(ev.title)} — RANDOMLOCK`;
  document.getElementById('ev-tag').textContent = L('ивент', 'event');
  document.getElementById('ev-meta').innerHTML = `<a href="../">${L('К рандомайзеру', 'To the randomizer')}</a><span class="seg" role="group" aria-label="Language">${['ru', 'en'].map((l) => `<button type="button" data-ev="lang" data-v="${l}" aria-pressed="${LANG === l}">${l.toUpperCase()}</button>`).join('')}</span>${window.DS_THEME ? window.DS_THEME.button() : ''}`;
  if (window.DS_THEME) window.DS_THEME.sync();
  markDev();
  initAnalytics('event');
  markOnce(DEMO ? 'event_demo' : 'event_visit');
  const err = await finishSignIn(LANG);
  mountAccount(document.querySelector('.top-side'), LANG, say);
  try { heroes = new Map((await fetch(`../data/${LANG}.json`).then((r) => r.json())).heroes.map((h) => [h.id, h])); } catch { root.innerHTML = `<p class="loading">${L('Не удалось загрузить героев. Обнови страницу.', 'Could not load the heroes. Refresh the page.')}</p>`; return; }
  await load(); render();
  if (err) say(err);
  // новые кадры открываем сами: пролог при первом заходе, дальше — после каждого пройденного этапа
  const seen = get(SEEN, 0), list = frames(view());
  if (srv && srv.user && seen < list.length) openStory(seen);
})();
