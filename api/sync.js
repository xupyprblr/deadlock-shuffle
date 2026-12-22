// Проверка матчей игрока: новые матчи → сверка с забранными сборками → зачёт этапов ивента.
import { activeEntry, playerEvents, compareBuild, pickPlayer, isWin, RANDOM_MIN, WINDOW_MS } from '../public/js/match.js';
import { applyMatches, stagePoints, sideOf } from '../public/js/events/engine.js';
import { EVENTS } from '../public/js/events/index.js';
import { matchHistory, matchItems, reference, steamProfile, DEADLOCK_API, DATA_URL } from './deadlock.js';

const DAY = 86400e3;
export const MANUAL_GAP = 5 * 60e3; // «Проверить матчи» — не чаще раза в 5 минут
const CRON_GAP = 30 * 60e3;
const CRON_PLAYERS = 2; // за один запуск Cron: у бесплатного Worker не больше 50 обращений к базе и сети
const WAIT_MAX = 8 * DAY; // дольше покупок из API не ждём
const ITEMS_PER_SYNC = 15;
// Обычные матчи против людей: обычный подбор, рейтинг, лаборатория героев, калибровка новичков. Лобби и боты не считаются.
const MATCH_MODES = [1, 4, 7, 8];
const GAME_NORMAL = 1; // «Уличная драка» идёт по другим правилам магазина

export const nets = (env) => ({ http: env.HTTP || ((...a) => fetch(...a)), api: env.DEADLOCK_API || DEADLOCK_API, data: env.DATA_URL || DATA_URL });

// ---------- прогресс ивента ----------
export async function loadProgress(db, account, eventId) {
  const row = await db.prepare('SELECT state, rev, created_at FROM progress WHERE account_id = ? AND event_id = ?').bind(account, eventId).first();
  return row ? { state: JSON.parse(row.state), rev: row.rev, at: row.created_at } : null;
}

// Прочитать прогресс, изменить чистой функцией и записать. Если кто-то записал между чтением и записью — повторить.
// fn(state | null) → новое состояние; вернула то же самое (null) — ничего не пишем.
export async function updateProgress(db, account, eventId, now, fn) {
  const ev = EVENTS[eventId];
  for (let i = 0; i < 3; i++) {
    const cur = await loadProgress(db, account, eventId);
    const state = fn(cur ? cur.state : null);
    if (!state) return cur && cur.state;
    const done = Object.values(state.stages).filter((p) => p.doneAt).length;
    const vals = [JSON.stringify(state), done, stagePoints(ev, state), sideOf(ev, state), now];
    const r = cur
      ? await db.prepare('UPDATE progress SET state = ?, done = ?, points = ?, side = ?, updated_at = ?, rev = rev + 1 WHERE account_id = ? AND event_id = ? AND rev = ?').bind(...vals, account, eventId, cur.rev).run()
      : await db.prepare('INSERT OR IGNORE INTO progress (state, done, points, side, updated_at, account_id, event_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(...vals, account, eventId, now).run();
    if (r.meta.changes) return state;
  }
  throw new Error('progress busy');
}

const toEngine = (m) => ({ id: m.match_id, hero: m.hero_id, team: m.team, start: m.started_at, win: !!m.win, counted: !!m.counted, full: !!m.full, takenAt: m.taken_at });

async function creditEvents(db, account, now) {
  const out = [];
  for (const ev of Object.values(EVENTS)) {
    const cur = await loadProgress(db, account, ev.id);
    if (!cur) continue;
    const { results } = await db.prepare("SELECT m.*, t.taken_at FROM matches m JOIN takes t ON t.id = m.take_id WHERE m.account_id = ? AND m.state = 'done' AND m.started_at >= ? ORDER BY m.started_at").bind(account, cur.at).all();
    if (!applyMatches(ev, cur.state, results.map(toEngine)).credited.length) continue;
    let credited = [];
    await updateProgress(db, account, ev.id, now, (state) => {
      const r = applyMatches(ev, state, results.map(toEngine));
      credited = r.credited;
      return credited.length ? r.state : null;
    });
    out.push(...credited.map((c) => ({ event: ev.id, ...c })));
  }
  return out;
}

// ---------- матчи ----------
const INSERT = `INSERT OR IGNORE INTO matches (account_id, match_id, hero_id, team, started_at, duration, win, kills, deaths, assists, souls, state, take_id)
  SELECT ?1, j.value ->> 0, j.value ->> 1, j.value ->> 2, j.value ->> 3, j.value ->> 4, j.value ->> 5, j.value ->> 6, j.value ->> 7, j.value ->> 8, j.value ->> 9, j.value ->> 10, j.value ->> 11 FROM json_each(?2) j`;
const CHECKED = `UPDATE matches SET state = 'done', hit = j.value ->> 1, total = j.value ->> 2, counted = j.value ->> 3, full = j.value ->> 4, order_pct = j.value ->> 5, skills_same = j.value ->> 6
  FROM json_each(?2) j WHERE matches.account_id = ?1 AND matches.match_id = j.value ->> 0`;

const takeEntry = (t) => ({ id: t.id, hero: { id: t.hero_id }, at: t.taken_at, items: JSON.parse(t.items), skills: JSON.parse(t.skills) });

// Проверить одного игрока. gap — минимальная пауза между попытками. null — ещё рано.
export async function syncPlayer(env, account, now, gap = MANUAL_GAP) {
  const db = env.DB, { http, api, data } = nets(env);
  const lock = await db.prepare('UPDATE users SET try_at = ? WHERE account_id = ? AND try_at <= ?').bind(now, account, now - gap).run();
  if (!lock.meta.changes) return null;
  const user = await db.prepare('SELECT created_at, synced_at, nick FROM users WHERE account_id = ?').bind(account).first();
  // матч попадает в API с задержкой, поэтому каждый раз перечитываем последние дни
  const since = Math.max(user.created_at, (user.synced_at || 0) - WAIT_MAX);

  const [history, known, takes] = await Promise.all([
    matchHistory(http, api, account, since),
    db.prepare('SELECT match_id FROM matches WHERE account_id = ? AND started_at >= ?').bind(account, since).all(),
    db.prepare('SELECT id, hero_id, items, skills, taken_at FROM takes WHERE account_id = ? AND taken_at >= ?').bind(account, since - WINDOW_MS).all(),
  ]);
  const have = new Set(known.results.map((m) => m.match_id));
  const entries = takes.results.map(takeEntry);
  const fresh = history.filter((m) => MATCH_MODES.includes(m.match_mode) && m.game_mode === GAME_NORMAL && !have.has(m.match_id)).map((m) => {
    const start = m.start_time * 1000;
    const take = activeEntry(entries, m.hero_id, start);
    return [m.match_id, m.hero_id, m.player_team, start, m.match_duration_s || 0, isWin(m) ? 1 : 0, m.player_kills || 0, m.player_deaths || 0, m.player_assists || 0, m.net_worth || 0, take ? 'wait' : 'own', take ? take.id : null];
  });
  if (fresh.length) await db.prepare(INSERT).bind(account, JSON.stringify(fresh)).run();

  const wait = (await db.prepare("SELECT m.match_id, m.hero_id, m.started_at, t.id, t.items, t.skills, t.taken_at FROM matches m JOIN takes t ON t.id = m.take_id WHERE m.account_id = ? AND m.state = 'wait' ORDER BY m.started_at DESC LIMIT ?").bind(account, ITEMS_PER_SYNC).all()).results;
  let checked = [];
  if (wait.length) {
    const [ref, metas] = await Promise.all([reference(http, data), matchItems(http, api, account, wait.map((m) => m.match_id))]);
    const byId = new Map(metas.map((m) => [m.match_id, m]));
    checked = wait.map((w) => {
      const player = byId.has(w.match_id) && pickPlayer(byId.get(w.match_id), account);
      const hero = ref.heroes.get(w.hero_id);
      if (!player || !hero || !player.events.length) return null;
      const r = compareBuild(takeEntry(w), playerEvents(player.events, hero, ref.itemsById), ref.itemsById, ref.bySlug);
      return [w.match_id, r.hit, r.total, r.hit >= RANDOM_MIN ? 1 : 0, r.collected ? 1 : 0, r.order == null ? null : Math.round(r.order * 100), r.skills.same];
    }).filter(Boolean);
    if (checked.length) await db.prepare(CHECKED).bind(account, JSON.stringify(checked)).run();
    await db.prepare("UPDATE matches SET state = 'lost' WHERE account_id = ? AND state = 'wait' AND started_at < ?").bind(account, now - WAIT_MAX).run();
  }
  const credited = await creditEvents(db, account, now);

  const profile = await steamProfile(http, api, account).catch(() => null); // ник и аватар могли смениться
  await db.prepare('UPDATE users SET synced_at = ?, nick = COALESCE(?, nick), avatar = COALESCE(?, avatar) WHERE account_id = ?').bind(now, profile && profile.nick, profile && profile.avatar, account).run();
  return { found: fresh.length, checked: checked.length, waiting: wait.length - checked.length, credited };
}

// Cron: игроки, у которых есть сборки не старше недели, начиная с тех, кого не проверяли дольше всех.
export async function syncDue(env, now) {
  const { results } = await env.DB.prepare('SELECT account_id FROM users u WHERE u.banned = 0 AND u.try_at <= ? AND EXISTS (SELECT 1 FROM takes t WHERE t.account_id = u.account_id AND t.taken_at >= ?) ORDER BY u.try_at LIMIT ?')
    .bind(now - CRON_GAP, now - WINDOW_MS - DAY, CRON_PLAYERS).all();
  for (const u of results) {
    try { await syncPlayer(env, u.account_id, now, CRON_GAP); } catch (e) { console.log('sync', u.account_id, e.message); }
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM logins WHERE created_at < ?').bind(now - DAY),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
  ]);
  return results.length;
}
