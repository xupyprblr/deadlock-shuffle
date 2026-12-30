// RANDOMLOCK API: Cloudflare Worker + D1. Вход через Steam, журнал забранных сборок, матчи и статистика игрока, ивенты.
// Развёртывание и описание ответов — api/README.md. Счётчик посещаемости — отдельный Worker (stats/), там личных данных нет.
//
//   GET  /auth/steam?c=…&back=…      начать вход (c — sha256 секрета из браузера, back — страница сайта)
//   GET  /auth/steam/return          сюда возвращает Steam
//   POST /auth/session {code, v}     обменять одноразовый код на ключ сессии
//   POST /auth/logout                выйти
//   GET  /me  · DELETE /me           профиль · удалить все свои данные
//   GET  /me/stats                   статистика по сборкам с сайта
//   POST /take                       игрок скопировал сборку в игру
//   POST /sync                       «Проверить матчи»
//   GET  /event/:id                  прогресс ивента (без входа — только общие числа)
//   POST /event/:id/choose|claim|feedback
//   GET  /vibelock/:code             WebSocket комнаты Vibelock (аркада)
//   GET  /admin/event/:id            сводка для Алекса (ключ админки, как у счётчика)
import { toSteam64, FULL, RANDOM_MIN } from '../public/js/match.js';
import { EVENTS, CURRENT_EVENT } from '../public/js/events/index.js';
import { choose, claim, bonusPoints, stagePoints, isOpen, stageOf, EventError } from '../public/js/events/engine.js';
import { steamLoginUrl, verifySteam, STEAM_OPENID } from './steam.js';
import { steamProfile, UpstreamError } from './deadlock.js';
import { stageSummary, funnel, claims, sides } from './summary.js';
import { ROOM_CODE, VibelockRoom } from './vibelock.js';
import { loadProgress, updateProgress, syncPlayer, syncDue, nets, MANUAL_GAP } from './sync.js';

export { VibelockRoom }; // Durable Object ищут среди экспортов главного файла
export const ORIGINS = ['https://randomlock.com', 'http://localhost:5173'];
const LOGIN_TTL = 10 * 60e3; // сколько живёт начатый вход
const CODE_TTL = 2 * 60e3; // сколько живёт одноразовый код после возврата из Steam
const SESSION_TTL = 60 * 86400e3;
const MAX_BODY = 4096;
const MSK = 3 * 3600e3;

class HttpError extends Error {
  constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; }
}
const need = (ok, status, code) => { if (!ok) throw new HttpError(status, code); };

// ---------- мелочи ----------
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

function cors(req) {
  const o = req.headers.get('Origin') || '';
  return ORIGINS.includes(o)
    ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
    : {};
}
const json = (req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const redirect = (url) => new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

async function body(req) {
  const text = await req.text();
  need(text.length <= MAX_BODY, 413, 'size');
  let b; try { b = JSON.parse(text); } catch { throw new HttpError(400, 'json'); }
  need(b && typeof b === 'object' && !Array.isArray(b), 400, 'json');
  return b;
}

// Куда можно вернуть игрока после входа. Пока ивент закрытый — только тестовый сайт /dev/ и localhost.
export function safeBack(v) {
  let u; try { u = new URL(v); } catch { return null; }
  if (!ORIGINS.includes(u.origin)) return null;
  if (u.hostname !== 'localhost' && !u.pathname.startsWith('/dev/')) return null;
  return u.origin + u.pathname + u.search;
}

// ---------- вход ----------
async function authStart(req, env, now) {
  const u = new URL(req.url);
  const back = safeBack(u.searchParams.get('back'));
  const challenge = u.searchParams.get('c') || '';
  need(back && /^[0-9a-f]{64}$/.test(challenge), 400, 'login');
  const id = random();
  await env.DB.prepare('INSERT INTO logins (id, challenge, back, created_at) VALUES (?, ?, ?, ?)').bind(id, challenge, back, now).run();
  return redirect(steamLoginUrl(`${u.origin}/auth/steam/return?state=${id}`, env.STEAM_OPENID || STEAM_OPENID));
}

async function authReturn(req, env, now) {
  const u = new URL(req.url);
  const id = u.searchParams.get('state') || '';
  const login = await env.DB.prepare('SELECT back FROM logins WHERE id = ? AND account_id IS NULL AND created_at > ?').bind(id, now - LOGIN_TTL).first();
  if (!login) return new Response('Вход устарел. Вернись на сайт и нажми «Войти через Steam» ещё раз.\nThis sign-in has expired. Go back to the site and try again.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (u.searchParams.get('openid.mode') === 'cancel') return redirect(login.back + '#steam-error=cancel');
  const account = await verifySteam(u.searchParams, `${u.origin}/auth/steam/return?state=${id}`, { endpoint: env.STEAM_OPENID || STEAM_OPENID, http: env.HTTP || fetch }).catch(() => null);
  if (!account) return redirect(login.back + '#steam-error=verify');
  // код одноразовый и бесполезен без секрета, который остался во вкладке, начавшей вход
  const code = random();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (account_id, created_at, seen_at) VALUES (?, ?, ?) ON CONFLICT (account_id) DO UPDATE SET seen_at = excluded.seen_at').bind(account, now, now),
    env.DB.prepare('UPDATE logins SET account_id = ?, code_h = ?, created_at = ? WHERE id = ?').bind(account, await sha256(code), now, id),
  ]);
  return redirect(`${login.back}#steam=${code}`);
}

async function authSession(req, env, now) {
  const { code, v } = await body(req);
  need(typeof code === 'string' && typeof v === 'string', 400, 'login');
  const codeH = await sha256(code);
  const row = await env.DB.prepare('DELETE FROM logins WHERE code_h = ? RETURNING challenge, account_id, created_at').bind(codeH).first();
  need(row && row.created_at > now - CODE_TTL && row.challenge === await sha256(v), 401, 'login');
  const token = random();
  await env.DB.prepare('INSERT INTO sessions (h, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), row.account_id, now, now + SESSION_TTL).run();
  // ник и аватар — сразу, чтобы не ждать первой проверки матчей; не вышло — не страшно
  const { http, api } = nets(env);
  const p = await steamProfile(http, api, row.account_id).catch(() => null);
  if (p) await env.DB.prepare('UPDATE users SET nick = COALESCE(?, nick), avatar = COALESCE(?, avatar) WHERE account_id = ?').bind(p.nick, p.avatar, row.account_id).run();
  return json(req, { token });
}

const bearer = (req) => { const h = req.headers.get('Authorization') || ''; return /^Bearer [0-9a-f]{64}$/.test(h) ? h.slice(7) : ''; };
async function player(req, env, now, required = true) {
  const t = bearer(req);
  const u = t && await env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.account_id = s.account_id WHERE s.h = ? AND s.expires_at > ?').bind(await sha256(t), now).first();
  if (!u && !required) return null;
  need(u, 401, 'auth');
  need(!u.banned, 403, 'banned');
  return u;
}

// ---------- профиль ----------
const publicUser = (u) => ({ account: u.account_id, steam64: toSteam64(u.account_id), nick: u.nick, avatar: u.avatar, since: u.created_at, synced: u.synced_at, nextSync: u.try_at + MANUAL_GAP });

async function me(req, env, now) {
  const u = await player(req, env, now);
  if (now - u.seen_at > 3600e3) await env.DB.prepare('UPDATE users SET seen_at = ? WHERE account_id = ?').bind(now, u.account_id).run();
  const p = await loadProgress(env.DB, u.account_id, CURRENT_EVENT);
  return json(req, { user: publicUser(u), event: { id: CURRENT_EVENT, state: p && p.state } });
}

async function forget(req, env, now) {
  const u = await player(req, env, now);
  await env.DB.batch(['sessions', 'logins', 'takes', 'matches', 'progress', 'feedback', 'users'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE account_id = ?`).bind(u.account_id)));
  return json(req, { ok: true });
}

const SUM = 'COUNT(*) AS matches, COALESCE(SUM(win), 0) AS wins';
async function stats(req, env, now) {
  const u = await player(req, env, now), a = u.account_id;
  const q = (sql) => env.DB.prepare(sql).bind(a);
  const [all, ours, full, takes, heroes, sources, recent] = (await env.DB.batch([
    q(`SELECT ${SUM} FROM matches WHERE account_id = ?`),
    q(`SELECT ${SUM}, AVG(hit) AS hit, AVG(order_pct) AS order_pct FROM matches WHERE account_id = ? AND counted = 1`),
    q(`SELECT ${SUM} FROM matches WHERE account_id = ? AND counted = 1 AND full = 1`),
    q('SELECT COUNT(DISTINCT k) AS builds, COUNT(DISTINCT hero_id) AS heroes FROM takes WHERE account_id = ?'),
    q(`SELECT hero_id, ${SUM}, SUM(full) AS full, SUM(kills) AS kills, SUM(deaths) AS deaths, SUM(assists) AS assists FROM matches WHERE account_id = ? AND counted = 1 GROUP BY hero_id ORDER BY matches DESC, wins DESC`),
    q(`SELECT t.source, ${SUM} FROM matches m JOIN takes t ON t.id = m.take_id WHERE m.account_id = ? AND m.counted = 1 GROUP BY t.source`),
    q('SELECT m.match_id, m.hero_id, m.started_at, m.duration, m.win, m.kills, m.deaths, m.assists, m.state, m.hit, m.total, m.counted, m.full, m.order_pct, t.source, t.items FROM matches m JOIN takes t ON t.id = m.take_id WHERE m.account_id = ? ORDER BY m.started_at DESC LIMIT 20'),
  ])).map((r) => r.results);
  return json(req, {
    user: publicUser(u), all: all[0], ours: ours[0], full: full[0], takes: takes[0], heroes, sources,
    recent: recent.map((m) => ({ ...m, items: JSON.parse(m.items) })),
  });
}

// ---------- сборки ----------
export function cleanTake(b) {
  const ids = (list, n, max) => Array.isArray(list) && list.length <= n && list.every((x) => isInt(x, 0, max));
  if (!isInt(b.hero, 1, 1e6) || !['random', 'team', 'casino'].includes(b.source)) return null;
  if (!ids(b.items, FULL, 4294967295) || new Set(b.items).size !== b.items.length) return null;
  // рандом всегда из 12 предметов; в сборке из казино их бывает меньше, но не меньше порога зачёта
  if (b.items.length < (b.source === 'casino' ? RANDOM_MIN : FULL)) return null;
  const skills = ids(b.skills, 40, 3) ? b.skills : [];
  const word = (v) => (typeof v === 'string' && /^[a-z]{1,16}$/.test(v) ? v : null);
  return { hero: b.hero, items: b.items, skills, source: b.source, mode: word(b.mode), invest: word(b.invest), build: isInt(b.build, 1, 1e10) ? b.build : null };
}

async function take(req, env, now) {
  const u = await player(req, env, now);
  const t = cleanTake(await body(req));
  need(t, 400, 'take');
  const k = (await sha256(`${t.hero}|${t.items.join(',')}`)).slice(0, 16);
  // повторный клик по той же кнопке — не новая сборка
  await env.DB.prepare('INSERT INTO takes (account_id, hero_id, items, skills, source, mode, invest, build_id, k, taken_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10 WHERE NOT EXISTS (SELECT 1 FROM takes WHERE account_id = ?1 AND k = ?9 AND taken_at > ?10 - 60000)')
    .bind(u.account_id, t.hero, JSON.stringify(t.items), JSON.stringify(t.skills), t.source, t.mode, t.invest, t.build, k, now).run();
  const p = await loadProgress(env.DB, u.account_id, CURRENT_EVENT);
  return json(req, { ok: true, event: { id: CURRENT_EVENT, state: p && p.state } });
}

async function sync(req, env, now) {
  const u = await player(req, env, now);
  let r;
  try { r = await syncPlayer(env, u.account_id, now); } catch (e) {
    console.log('sync', e.message);
    throw new HttpError(502, e instanceof UpstreamError ? e.code : 'sync', { nextSync: now + MANUAL_GAP });
  }
  if (!r) throw new HttpError(429, 'wait', { nextSync: u.try_at + MANUAL_GAP });
  return json(req, { ...r, nextSync: now + MANUAL_GAP });
}

// ---------- ивент ----------
const dayCounts = (env, account, from) => env.DB.prepare(`SELECT COUNT(DISTINCT k) AS n FROM takes WHERE account_id = ? AND taken_at >= ? GROUP BY (taken_at + ${MSK}) / 86400000`).bind(account, from).all().then((r) => r.results.map((x) => x.n));

async function eventInfo(req, env, now, ev) {
  const u = await player(req, env, now, false);
  const sides = env.DB.prepare('SELECT side, COUNT(*) AS n FROM progress WHERE event_id = ? AND done >= ? GROUP BY side').bind(ev.id, ev.stages.length).all();
  if (!u) return json(req, { open: isOpen(ev, now), user: null, state: null, bonus: 0, recent: [], sides: (await sides).results });
  const p = await loadProgress(env.DB, u.account_id, ev.id);
  const cur = p && Object.values(p.state.stages).find((s) => !s.doneAt);
  const [counts, recent, takes, notes] = p ? await Promise.all([
    dayCounts(env, u.account_id, p.at),
    // матчи после выбора текущего спутника: страница объясняет, почему матч ещё не засчитан
    cur ? env.DB.prepare('SELECT m.match_id AS id, m.hero_id AS hero, m.team, m.started_at AS start, m.win, m.state, m.hit, m.total, m.counted, m.full, t.taken_at AS takenAt FROM matches m LEFT JOIN takes t ON t.id = m.take_id WHERE m.account_id = ? AND m.started_at >= ? ORDER BY m.started_at DESC LIMIT 5').bind(u.account_id, cur.chosenAt).all() : { results: [] },
    cur ? env.DB.prepare('SELECT hero_id AS hero, source, taken_at AS at FROM takes WHERE account_id = ? AND taken_at >= ? ORDER BY taken_at DESC LIMIT 5').bind(u.account_id, cur.chosenAt).all() : { results: [] },
    env.DB.prepare('SELECT stage, rating, text FROM feedback WHERE account_id = ? AND event_id = ?').bind(u.account_id, ev.id).all(),
  ]) : [[], { results: [] }, { results: [] }, { results: [] }];
  return json(req, { open: isOpen(ev, now), user: publicUser(u), state: p && p.state, bonus: bonusPoints(ev, counts), recent: recent.results, takes: takes.results, feedback: notes.results, sides: (await sides).results });
}

async function eventAction(req, env, now, ev, act) {
  const u = await player(req, env, now), a = u.account_id;
  const b = await body(req);
  if (act === 'choose') return json(req, { state: await updateProgress(env.DB, a, ev.id, now, (s) => choose(ev, s, b.stage, b.option, now)) });
  if (act === 'claim') {
    const p = await loadProgress(env.DB, a, ev.id);
    const bonus = p ? bonusPoints(ev, await dayCounts(env, a, p.at)) : 0;
    return json(req, { state: await updateProgress(env.DB, a, ev.id, now, (s) => claim(ev, s, b.reward, stagePoints(ev, s) + bonus)) });
  }
  // отзыв: оценка 1–5 и короткий текст; stage 0 — об ивенте целиком
  need((b.stage === 0 || stageOf(ev, b.stage)) && isInt(b.rating, 1, 5), 400, 'feedback');
  const text = typeof b.text === 'string' ? b.text.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 500) : '';
  await env.DB.prepare('INSERT INTO feedback (account_id, event_id, stage, rating, text, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (account_id, event_id, stage) DO UPDATE SET rating = excluded.rating, text = excluded.text, created_at = excluded.created_at')
    .bind(a, ev.id, b.stage, b.rating, text, now).run();
  return json(req, { ok: true });
}

// Ключ админки один и хранится только у счётчика: спрашиваем его через service binding, своего секрета у этого Worker нет.
// Пускаем только на явные 200: нет привязки, ошибка счётчика или неверный ключ — закрыто.
async function isAdmin(req, env) {
  const key = req.headers.get('Authorization');
  if (!key || !env.STATS) return false;
  try { return (await env.STATS.fetch('https://stats/stats?env=dev&days=1', { headers: { Authorization: key } })).status === 200; } catch { return false; }
}

async function adminEvent(req, env, now, ev) {
  need(await isAdmin(req, env), 401, 'auth');
  const day = `(taken_at + ${MSK}) / 86400000`;
  const q = (sql, ...args) => { const st = env.DB.prepare(sql); return args.length ? st.bind(...args) : st; };
  const [rows, feedback, people, signups, last, active, took, played, sources, matches, heroes] = (await env.DB.batch([
    q('SELECT p.account_id, u.nick, p.done, p.points, p.side, p.state, p.created_at, p.updated_at FROM progress p LEFT JOIN users u ON u.account_id = p.account_id WHERE p.event_id = ? ORDER BY p.done DESC, p.points DESC LIMIT 500', ev.id),
    q('SELECT f.stage, f.rating, f.text, f.created_at, u.nick FROM feedback f LEFT JOIN users u ON u.account_id = f.account_id WHERE f.event_id = ? ORDER BY f.created_at DESC LIMIT 500', ev.id),
    q('SELECT COUNT(*) AS n, COALESCE(SUM(seen_at >= ?), 0) AS day FROM users', now - 86400e3),
    q(`SELECT date((created_at + ${MSK}) / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM users WHERE created_at >= ? GROUP BY 1 ORDER BY 1`, now - 30 * 86400e3),
    q('SELECT account_id, MAX(taken_at) AS at FROM takes GROUP BY account_id'),
    // дней со сборкой на человека: больше одного — вернулся
    q(`SELECT COUNT(*) AS n, COALESCE(SUM(days > 1), 0) AS back FROM (SELECT COUNT(DISTINCT ${day}) AS days FROM takes GROUP BY account_id)`),
    q('SELECT COUNT(*) AS n FROM progress p WHERE p.event_id = ? AND EXISTS (SELECT 1 FROM takes t WHERE t.account_id = p.account_id AND t.taken_at >= p.created_at)', ev.id),
    q('SELECT COUNT(*) AS n FROM progress p WHERE p.event_id = ? AND EXISTS (SELECT 1 FROM matches m WHERE m.account_id = p.account_id AND m.counted = 1 AND m.started_at >= p.created_at)', ev.id),
    q('SELECT source, COALESCE(mode, \'\') AS mode, COUNT(*) AS takes, COUNT(DISTINCT account_id) AS players FROM takes GROUP BY 1, 2 ORDER BY takes DESC'),
    q('SELECT t.source, COUNT(*) AS matches, SUM(m.counted) AS counted, SUM(m.counted AND m.win) AS wins, SUM(m.full) AS full, SUM(m.state = \'wait\') AS wait, SUM(m.state = \'lost\') AS lost FROM matches m JOIN takes t ON t.id = m.take_id GROUP BY t.source'),
    q('SELECT t.hero_id, COUNT(*) AS takes, COUNT(DISTINCT t.account_id) AS players FROM takes t GROUP BY t.hero_id ORDER BY takes DESC LIMIT 15'),
  ])).map((r) => r.results);
  const list = rows.map((p) => ({ ...p, state: JSON.parse(p.state) }));
  return json(req, {
    event: ev.id, users: people[0].n, activeDay: people[0].day, signups,
    funnel: funnel(ev, list, { users: people[0].n, took: took[0].n, played: played[0].n }),
    stages: stageSummary(ev, list, new Map(last.map((x) => [x.account_id, x.at])), now),
    sides: sides(ev, list), claims: claims(ev, list), returned: active[0],
    sources, matches, heroes, feedback,
    players: list.map(({ state, account_id, ...p }) => p),
  });
}

// ---------- аркада: комната Vibelock ----------
function vibelock(req, env, code) {
  need(ROOM_CODE.test(code), 404, 'path');
  need((req.headers.get('Upgrade') || '').toLowerCase() === 'websocket', 426, 'upgrade');
  need(ORIGINS.includes(req.headers.get('Origin')), 403, 'origin');
  return env.VIBELOCK.get(env.VIBELOCK.idFromName(code)).fetch(req);
}

// ---------- маршруты ----------
async function route(req, env, now) {
  const { pathname } = new URL(req.url);
  const at = `${req.method} ${pathname}`;
  if (env.LIMIT) need((await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || '' })).success, 429, 'rate');
  switch (at) {
    case 'GET /auth/steam': return authStart(req, env, now);
    case 'GET /auth/steam/return': return authReturn(req, env, now);
    case 'POST /auth/session': return authSession(req, env, now);
    case 'POST /auth/logout': await env.DB.prepare('DELETE FROM sessions WHERE h = ?').bind(await sha256(bearer(req))).run(); return json(req, { ok: true });
    case 'GET /me': return me(req, env, now);
    case 'DELETE /me': return forget(req, env, now);
    case 'GET /me/stats': return stats(req, env, now);
    case 'POST /take': return take(req, env, now);
    case 'POST /sync': return sync(req, env, now);
  }
  if (req.method === 'GET' && pathname.startsWith('/vibelock/')) return vibelock(req, env, pathname.slice(10));
  const m = pathname.match(/^(\/admin)?\/event\/([a-z0-9-]{1,60})(?:\/(choose|claim|feedback))?$/);
  const ev = m && Object.hasOwn(EVENTS, m[2]) ? EVENTS[m[2]] : null;
  if (ev && m[1] && !m[3] && req.method === 'GET') return adminEvent(req, env, now, ev);
  if (ev && !m[1] && !m[3] && req.method === 'GET') return eventInfo(req, env, now, ev);
  if (ev && !m[1] && m[3] && req.method === 'POST') return eventAction(req, env, now, ev, m[3]);
  throw new HttpError(404, 'path');
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    try {
      return await route(req, env, Date.now());
    } catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.code, ...e.extra }, e.status);
      if (e instanceof EventError) return json(req, { error: e.code }, 409);
      console.error(e);
      return json(req, { error: 'server' }, 500);
    }
  },
  async scheduled(_event, env) {
    await syncDue(env, Date.now());
  },
};
