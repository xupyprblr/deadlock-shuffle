// Аккаунт игрока: вход через Steam, ключ сессии, отправка забранных сборок на сервер (api/).
// Пока только на тестовом сайте (/dev/) и localhost: на основном apiOn = false, ничего не рисуется и не отправляется.
import { IS_DEV, NS } from './env.js';
import { EVENTS, CURRENT_EVENT } from './events/index.js';
import { viewOf } from './events/engine.js';
import { track } from './analytics.js';

const LOCAL = typeof location !== 'undefined' && location.hostname === 'localhost';
export const apiOn = IS_DEV || LOCAL;
// с localhost — node api/dev.mjs: он отдаёт и сайт, и API с одного адреса, поэтому CSP менять не нужно
export const API_URL = LOCAL ? location.origin + '/api' : 'https://randomlock-api.randomlock.workers.dev';
const KEY = NS + 'ds:session';
const VERIFIER = NS + 'ds:login';
const HERE = new URL('..', import.meta.url).href; // корень сайта: / или /dev/

export const eventUrl = HERE + 'event/';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TXT = {
  ru: { login: 'Войти через Steam', profile: 'Профиль', logout: 'Выйти', event: 'Ивент', stage: 'этап', done: 'пройден',
    saved: 'Сборка записана. Сыграй её в Deadlock, и матч попадёт в статистику', savedEvent: 'Сборка записана для этапа «{s}». Сыграй её в Deadlock', savedOther: 'Сборка записана, но для этапа «{s}» нужен другой герой',
    cancel: 'Вход отменён', verify: 'Steam не подтвердил вход. Попробуй ещё раз', offline: 'Сервер входа пока недоступен. Попробуй позже' },
  en: { login: 'Sign in through Steam', profile: 'Profile', logout: 'Sign out', event: 'Event', stage: 'stage', done: 'completed',
    saved: 'Build saved. Play it in Deadlock and the match will count in your stats', savedEvent: 'Build saved for “{s}”. Now play it in Deadlock', savedOther: 'Build saved, but “{s}” needs a different hero',
    cancel: 'Sign-in cancelled', verify: 'Steam did not confirm the sign-in. Try again', offline: 'The sign-in server is unavailable right now. Try later' },
};
const tx = (lang) => TXT[lang === 'en' ? 'en' : 'ru'];

const token = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const setToken = (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch {} };
export const signedIn = () => apiOn && !!token();

export class ApiError extends Error {
  constructor(status, data) { super(data.error || 'server'); this.status = status; this.code = data.error || 'server'; this.data = data; }
}
export async function api(method, path, body) {
  const t = token();
  let r;
  try { r = await fetch(API_URL + path, { method, headers: { ...(t ? { Authorization: 'Bearer ' + t } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new ApiError(0, { error: 'offline' }); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && t) { setToken(''); mePromise = null; } // сессия кончилась
  if (!r.ok) throw new ApiError(r.status, data);
  return data;
}

// Воронка ивента в счётчике: каждое имя уходит один раз с браузера, поэтому числа в админке — это люди, а не клики.
// Разрезов нет: события без белого списка stats/worker.js считаются только итогом. Подписи — js/admin-event.js.
const MARKS = NS + 'ds:marks';
export function markOnce(name) {
  if (!apiOn) return;
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(MARKS)) || []; } catch {}
  if (seen.includes(name)) return;
  try { localStorage.setItem(MARKS, JSON.stringify([...seen, name])); } catch {}
  track(name);
}

// ---------- вход ----------
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// Секрет остаётся в этой вкладке, серверу уходит только его sha256: чужой ссылкой с кодом войти нельзя.
export async function signIn() {
  const v = hex(crypto.getRandomValues(new Uint8Array(32)));
  try { sessionStorage.setItem(VERIFIER, v); } catch {}
  const c = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  // сервер может быть выключен — проверяем до ухода со страницы, чтобы не бросить игрока на странице ошибки
  await api('GET', `/event/${CURRENT_EVENT}`);
  location.href = `${API_URL}/auth/steam?c=${c}&back=${encodeURIComponent(location.origin + location.pathname + location.search)}`;
}

// Код входа убираем из адреса сразу при загрузке модуля, до аналитики и до того, как страница начнёт менять ссылку.
const returned = apiOn && location.hash.match(/^#steam(-error)?=([\w-]+)$/);
if (returned) history.replaceState(null, '', location.pathname + location.search);

// Вернулись из Steam: обменять код из адреса на ключ сессии. Возвращает текст ошибки или ''.
let finishing = null;
export function finishSignIn(lang) {
  if (!finishing) finishing = (async () => {
    const m = returned;
    if (!m) return '';
    if (m[1]) { markOnce('signin_fail'); return tx(lang)[m[2] === 'cancel' ? 'cancel' : 'verify']; }
    let v = ''; try { v = sessionStorage.getItem(VERIFIER) || ''; sessionStorage.removeItem(VERIFIER); } catch {}
    try { setToken((await api('POST', '/auth/session', { code: m[2], v })).token); mePromise = null; markOnce('signin_ok'); return ''; } catch (e) { markOnce('signin_fail'); return tx(lang)[e.code === 'offline' ? 'offline' : 'verify']; }
  })();
  return finishing;
}

export async function signOut() {
  await api('POST', '/auth/logout').catch(() => {});
  setToken('');
  location.reload();
}

let mePromise = null;
export function me() {
  if (!signedIn()) return Promise.resolve(null);
  if (!mePromise) { mePromise = api('GET', '/me').catch(() => null); }
  return mePromise;
}

// ---------- сборка забрана ----------
// res: { hero, items, skills, source, mode, invest, build }; say(текст) — тост страницы
export async function sendTake(res, lang, say) {
  if (!signedIn()) return;
  try {
    const r = await api('POST', '/take', res);
    mePromise = null;
    const v = r.event.state && viewOf(EVENTS[r.event.id], r.event.state);
    const cur = v && v.current, prog = cur && r.event.state.stages[cur.id];
    const x = tx(lang);
    let msg = x.saved;
    if (prog) {
      const opt = cur.options.find((o) => o.key === prog.option);
      msg = (!opt.heroes || opt.heroes.includes(res.hero) ? x.savedEvent : x.savedOther).replace('{s}', cur.title[lang === 'en' ? 'en' : 'ru']);
    }
    // сначала пусть прочитают «код скопирован»
    if (say) setTimeout(() => say(msg), 3200);
  } catch {}
}

// ---------- плашка в шапке ----------
const STEAM_ICON = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4h9v16h-9"/><path d="M4 12h10M10.5 8 14.5 12l-4 4"/></svg>';
export const signInButton = (lang) => `<button type="button" class="acc-login" data-acc="login">${STEAM_ICON}<span>${tx(lang).login}</span></button>`;

// host — .top-side страницы. Рисует «Войти через Steam» или ник, этап ивента и «Выйти».
export async function mountAccount(host, lang, say = () => {}) {
  if (!apiOn || !host) return;
  let el = host.querySelector('.acc');
  if (!el) { el = document.createElement('div'); el.className = 'acc'; host.appendChild(el); }
  bindClicks(lang, say);
  const err = await finishSignIn(lang);
  if (err) say(err);
  const m = await me();
  const x = tx(lang), l = lang === 'en' ? 'en' : 'ru';
  const ev = EVENTS[CURRENT_EVENT];
  const v = m && viewOf(ev, m.event.state);
  const note = !v || !m.event.state ? '' : v.finished ? x.done : `${x.stage} ${v.current.id} · ★${v.stars}`;
  el.innerHTML = `<a class="acc-event" href="${esc(eventUrl)}" title="${esc(ev.title[l])}"><b>${x.event}</b>${note ? `<span>${esc(note)}</span>` : ''}</a>${m
    ? `<a class="acc-me" href="${esc(HERE)}my.html" title="${x.profile}">${m.user.avatar ? `<img src="${esc(m.user.avatar)}" alt="" width="26" height="26">` : ''}<span>${esc(m.user.nick || x.profile)}</span></a><button type="button" class="acc-out" data-acc="logout">${x.logout}</button>`
    : signInButton(lang)}`;
}

let bound = null;
function bindClicks(lang, say) {
  const first = !bound;
  bound = { lang, say };
  if (!first) return;
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-acc]');
    if (!b) return;
    if (b.dataset.acc === 'logout') signOut();
    else { b.disabled = true; markOnce('signin_click'); signIn().catch(() => { b.disabled = false; bound.say(tx(bound.lang).offline); }); }
  });
}

// ---------- крутка для этапа ивента: ./?pool=15,31 ----------
// Страница крутит только этих героев, настройки игрока при этом не меняются.
export function eventPool(valid) {
  if (!apiOn) return null;
  let ids = [];
  try { ids = (new URL(location.href).searchParams.get('pool') || '').split(',').map(Number).filter(valid); } catch {}
  return ids.length ? [...new Set(ids)] : null;
}
export function poolBar(lang, names) {
  const el = document.createElement('div');
  el.className = 'acc-pool';
  el.innerHTML = lang === 'en'
    ? `<span>Spinning for the event: <b>${esc(names.join(', '))}</b>. Then press “Copy to game”.</span><a href="${esc(eventUrl)}">Back to the event</a>`
    : `<span>Крутим для ивента: <b>${esc(names.join(', '))}</b>. Потом нажми «Скопировать в игру».</span><a href="${esc(eventUrl)}">Вернуться к ивенту</a>`;
  return el;
}
