// «Мои рандомы», верхний блок: статистика игрока с сервера (вход через Steam). Без входа — предложение войти.
// Старая проверка в браузере (my.js, ручной SteamID) остаётся ниже: после входа она свёрнута.
import { getLang } from './lang.js';
import { initAnalytics } from './analytics.js';
import { apiOn, api, me, signedIn, signOut, signInButton, mountAccount, finishSignIn } from './account.js';

const LANG = getLang(), EN = LANG === 'en';
const L = (ru, en) => (EN ? en : ru);
const box = document.getElementById('me');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (Number.isFinite(+v) ? Math.trunc(+v) : 0);
const wr = (x) => (x.matches ? Math.round((x.wins / x.matches) * 100) + '%' : '—');
const when = (ms) => new Date(ms).toLocaleString(EN ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const SOURCE = { random: L('Рандом', 'Randomizer'), team: L('Команда', 'Team'), casino: L('Казино билдов', 'Build Casino') };
const WAIT = {
  wait: L('ждём покупки из API', 'waiting for purchases from the API'), lost: L('покупки так и не пришли', 'purchases never arrived'),
};
let note = '', busy = false, d = null, heroes = new Map();

const tile = (value, label, sub = '') => `<div class="me-tile"><b>${esc(value)}</b><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
const heroCell = (id) => { const h = heroes.get(id); return `<span class="me-hero">${h && h.small ? `<img src="${esc(h.small)}" alt="" width="30" height="30" loading="lazy">` : ''}${esc(h ? h.name : id)}</span>`; };

function recentRow(m) {
  const mark = m.state !== 'done' ? `<span class="muted">${esc(WAIT[m.state])}</span>`
    : `<span class="my-badge ${m.full ? 'full' : m.counted ? 'rand' : ''}">${m.full ? L('Затар собран', 'Full build') : `${num(m.hit)}/${num(m.total)} ${L('предметов', 'items')}`}</span>`;
  return `<li><span class="my-res ${m.win ? 'win' : 'loss'}">${m.win ? L('Победа', 'Win') : L('Поражение', 'Loss')}</span>${heroCell(m.hero_id)}
    <span class="muted">${when(m.started_at)} · ${num(m.kills)}/${num(m.deaths)}/${num(m.assists)} · ${esc(SOURCE[m.source] || m.source)}</span>${mark}</li>`;
}

function render() {
  const u = d.user, avg = d.ours.hit ? d.ours.hit.toFixed(1).replace('.', EN ? '.' : ',') : '—';
  const wait = Math.max(0, u.nextSync - Date.now());
  box.innerHTML = `
    <h1 class="lab-title">${L('Мои рандомы', 'My randoms')}</h1>
    <p class="my-lead">${L(`Считаем с ${new Date(u.since).toLocaleDateString('ru-RU')}: какие сборки ты унёс с сайта и что из них вышло в матчах. Матч засчитан, если куплено хотя бы 6 предметов сборки. Он появляется здесь через несколько часов после игры.`, `Counting since ${new Date(u.since).toLocaleDateString('en-US')}: which builds you took from the site and how they did in matches. A match counts if you bought at least 6 items of the build. It shows up here a few hours after the game.`)}</p>
    <div class="me-tiles">
      ${tile(d.takes.builds, L('сборок забрано', 'builds taken'), L(`разных героев: ${num(d.takes.heroes)}`, `different heroes: ${num(d.takes.heroes)}`))}
      ${tile(d.ours.matches, L('матчей на рандоме', 'matches on randoms'), L(`из ${num(d.all.matches)} всего`, `of ${num(d.all.matches)} total`))}
      ${tile(wr(d.ours), L('винрейт на рандоме', 'win rate on randoms'), L(`во всех матчах ${wr(d.all)}`, `${wr(d.all)} in all matches`))}
      ${tile(d.full.matches, L('затаров собрано целиком', 'full builds completed'), d.full.matches ? L(`побед ${num(d.full.wins)}`, `${num(d.full.wins)} wins`) : '')}
      ${tile(avg, L('предметов в среднем', 'items on average'), L('из 12', 'of 12'))}
    </div>
    <div class="my-actions">
      <button class="btn" data-me="sync" ${busy || wait ? 'disabled' : ''}><span>${busy ? L('Проверяю…', 'Checking…') : wait ? L(`Проверить можно через ${Math.ceil(wait / 60e3)} мин`, `Next check in ${Math.ceil(wait / 60e3)} min`) : L('Проверить матчи', 'Check matches')}</span></button>
      <span class="my-status" role="status">${esc(note || (u.synced ? L('Последняя проверка: ', 'Last check: ') + when(u.synced) : L('Матчи ещё не проверялись', 'No checks yet')))}</span>
    </div>
    ${d.heroes.length ? `<section class="my-box"><h2>${L('Герои', 'Heroes')}</h2><div class="me-scroll"><table class="me-table">
      <thead><tr><th>${L('Герой', 'Hero')}</th><th>${L('Матчи', 'Matches')}</th><th>${L('Винрейт', 'Win rate')}</th><th>KDA</th><th>${L('Собрано', 'Full builds')}</th></tr></thead>
      <tbody>${d.heroes.map((h) => `<tr><td>${heroCell(h.hero_id)}</td><td>${num(h.matches)}</td><td>${wr(h)}</td><td>${((h.kills + h.assists) / Math.max(1, h.deaths)).toFixed(1)}</td><td>${num(h.full)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section class="my-box"><h2>${L('Матчи со сборками с сайта', 'Matches with builds from the site')}</h2>
      ${d.recent.length ? `<ul class="me-recent">${d.recent.map(recentRow).join('')}</ul>` : `<p class="my-none">${L('Пока пусто. Возьми сборку в <a href="./">Рандоме</a> или <a href="slots.html">Казино билдов</a>, нажми «Скопировать в игру» и сыграй.', 'Nothing yet. Take a build in the <a href="./">Randomizer</a> or <a href="slots.html">Build Casino</a>, press “Copy to game” and play it.')}</p>`}
    </section>
    <p class="me-data">${L('Храним SteamID, ник, аватар, забранные сборки и матчи с первого входа.', 'We store your SteamID, name, avatar, the builds you took and matches since your first sign-in.')} <button class="my-del" data-me="forget">${L('Удалить мои данные', 'Delete my data')}</button></p>`;
}

async function load() {
  d = await api('GET', '/me/stats');
  render();
}

async function sync() {
  if (busy) return;
  busy = true; render();
  try {
    const r = await api('POST', '/sync');
    note = L(`Новых матчей: ${r.found}, сверено со сборками: ${r.checked}${r.waiting ? `, ждут данных: ${r.waiting}` : ''}`, `New matches: ${r.found}, compared with builds: ${r.checked}${r.waiting ? `, waiting for data: ${r.waiting}` : ''}`);
  } catch (e) {
    note = e.code === 'upstream' ? L('Deadlock API сейчас не отвечает. Попробуй через 5 минут', 'Deadlock API is not responding. Try again in 5 minutes') : e.code === 'protected' ? L('Ты скрыл свои матчи в Deadlock API, поэтому сайт их не видит. Открыть их можно на deadlock-api.com', 'You have hidden your matches in Deadlock API, so the site cannot see them. You can unhide them at deadlock-api.com') : e.code === 'blocked' ? L('Deadlock API временно не пускает наш сервер. Матчи не пропадут, проверим позже', 'Deadlock API is temporarily refusing our server. Your matches are safe, we will check later') : e.code === 'wait' ? '' : L('Не получилось проверить матчи', 'Could not check matches');
  }
  busy = false;
  await load().catch(render);
}

box.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-me]');
  if (!b) return;
  if (b.dataset.me === 'sync') sync();
  if (b.dataset.me === 'forget' && confirm(L('Удалить профиль, сборки, матчи и прогресс ивента? Вернуть их будет нельзя.', 'Delete your profile, builds, matches and event progress? This cannot be undone.'))) {
    try { await api('DELETE', '/me'); signOut(); } catch { note = L('Не получилось удалить', 'Could not delete'); render(); }
  }
});

(async function boot() {
  if (!apiOn) return;
  initAnalytics('my');
  const say = (text) => { note = text; const el = box.querySelector('.my-status'); if (el) el.textContent = text; };
  const err = await finishSignIn(LANG);
  mountAccount(document.querySelector('.top-side'), LANG, say);
  if (!signedIn() || !(await me())) {
    box.innerHTML = `<section class="my-box"><h2>${L('Статистика твоих сборок', 'Your build stats')}</h2>
      <p class="my-lead">${L('Войди через Steam: сайт запомнит сборки, которые ты уносишь в игру, и покажет матчи, винрейт и собранные затары. Пароль вводится только на сайте Steam.', 'Sign in through Steam: the site will remember the builds you take into the game and show your matches, win rate and completed builds. Your password is only entered on the Steam site.')}</p>
      <div class="acc me-login">${signInButton(LANG)}</div><p class="my-status" role="status">${esc(err || note)}</p></section>`;
    return;
  }
  const old = document.getElementById('my'), wrap = document.createElement('details');
  wrap.className = 'me-old';
  wrap.innerHTML = `<summary>${L('Проверка в браузере (старая версия, без сервера)', 'In-browser check (old version, in Russian)')}</summary>`;
  old.before(wrap); wrap.append(old);
  try {
    const data = await fetch(`data/${LANG}.json`).then((r) => r.json());
    heroes = new Map(data.heroes.map((h) => [h.id, h]));
    await load();
  } catch { box.innerHTML = `<p class="lab-error">${L('Не удалось загрузить статистику. Обнови страницу.', 'Could not load your stats. Refresh the page.')}</p>`; }
})();
