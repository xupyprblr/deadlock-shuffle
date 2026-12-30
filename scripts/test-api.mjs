// Тест API (api/) и движка ивентов на базе SQLite в памяти, без сети: node scripts/test-api.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker, { safeBack, cleanTake } from '../api/worker.js';
import { memDB } from '../api/memdb.mjs';
import { parsePartial, reference } from '../api/deadlock.js';
import statsWorker from '../stats/worker.js';
import { stageSummary, claims, median } from '../api/summary.js';
import { verifySteam, steamLoginUrl, STEAM_OPENID } from '../api/steam.js';
import { toSteam64, playerEvents, pickPlayer } from '../public/js/match.js';
import { EVENTS, CURRENT_EVENT } from '../public/js/events/index.js';
import { ART } from '../public/js/events/under-the-apple.art.js';
import * as E from '../public/js/events/engine.js';

const read = async (p) => JSON.parse(await readFile(new URL(p, import.meta.url), 'utf8'));
const data = await read('../public/data/en.json');
const families = (await read('../events/hero-families.json')).families;
const sample = await read('./fixtures/match-sample.json');
const ev = EVENTS[CURRENT_EVENT];

// ---------- конфиг ивента ----------
const heroIds = new Set(data.heroes.map((h) => h.id));
const both = (t, where) => assert.ok(t && t.ru && t.en, `нет RU/EN: ${where}`);
both(ev.title, 'title'); both(ev.lead, 'lead'); both(ev.currency, 'currency');
const artKey = (k) => assert.ok(k in ART, `нет ключа арта ${k}`);
for (const f of [...ev.prologue, ...Object.values(ev.epilogue)]) { both(f.text, f.art); both(f.who, f.art); artKey(f.art); }
assert.deepEqual(ev.stages.map((s) => s.id), [1, 2, 3, 4, 5, 6]);
for (const s of ev.stages) {
  for (const k of ['title', 'intro', 'urn', 'outro']) both(s[k], `этап ${s.id} ${k}`);
  artKey(s.art); artKey(s.comic); artKey(s.mood); artKey('outro-' + s.id);
  if (!s.final) for (const o of s.options) artKey(`meet-${s.id}-${o.key}`);
  assert.equal(new Set(s.options.map((o) => o.key)).size, s.options.length);
  for (const o of s.options) {
    both(o.why, `${s.id}/${o.key}`);
    if (o.heroes) for (const id of o.heroes) assert.ok(heroIds.has(id), `этап ${s.id}: героя ${id} нет в игре`);
    if (o.family) { artKey('family-' + o.family); assert.deepEqual(o.heroes, families.find((f) => f.key === o.family).heroes, `семейство ${o.family} разошлось с hero-families.json`); }
    if (o.team !== undefined) assert.ok(ev.epilogue[o.key], `нет эпилога ${o.key}`);
  }
}
for (const r of ev.track) { both(r.name, r.id); artKey('reward-' + r.id); }
assert.ok(ev.track.every((r, i) => !i || r.at > ev.track[i - 1].at));
assert.ok(ev.track.at(-1).at <= ev.stages.length * ev.starPoints[3], 'трек проходится без бонусов');

// ---------- движок ----------
{
  const M = (o) => ({ id: 1, hero: 18, team: 0, start: 2000, win: true, counted: true, full: false, takenAt: 1500, ...o });
  const code = (fn) => { try { fn(); return ''; } catch (e) { return e.code; } };
  let s = E.choose(ev, null, 1, 'mo-krill', 1000);
  assert.equal(code(() => E.choose(ev, s, 2, 'bebop', 1000)), 'stage', 'этап 2 закрыт, пока не пройден 1');
  assert.equal(code(() => E.choose(ev, s, 1, 'lash', 1000)), 'option');
  assert.equal(code(() => E.choose({ ...ev, end: '2026-01-01T00:00:00Z' }, s, 1, 'vyper', Date.parse('2026-02-01'))), 'closed');
  assert.equal(E.choose(ev, s, 1, 'mo-krill', 9000).stages[1].chosenAt, 1000, 'тот же выбор не сдвигает время');
  const why = (o) => E.whyNot(ev.stages[0], s.stages[1], M(o));
  assert.deepEqual([why({}), why({ hero: 15 }), why({ takenAt: 900 }), why({ counted: false })], ['', 'hero', 'early', 'build']);
  // два подходящих матча: этап закрывает первый, второй на следующий этап не переносится
  let r = E.applyMatches(ev, s, [M({ id: 2, start: 3000 }), M({ id: 1, win: false })]);
  assert.deepEqual(r.credited, [{ stage: 1, match: 1, stars: 1 }]);
  assert.ok(!s.stages[1].doneAt, 'исходное состояние не меняется');
  s = r.state;
  assert.equal(E.currentStage(ev, s).id, 2);
  // проходим до финала
  const keys = ['bebop', 'haze', 'graves', 'kelvin'], heroes = [15, 13, 76, 12];
  keys.forEach((k, i) => {
    const t = 10000 * (i + 1);
    s = E.choose(ev, s, i + 2, k, t);
    s = E.applyMatches(ev, s, [M({ id: 10 + i, hero: heroes[i], start: t + 20, takenAt: t + 10, full: true })]).state;
    assert.equal(s.stages[i + 2].stars, 3);
  });
  s = E.choose(ev, s, 6, 'mother', 60000);
  const last = (o) => E.whyNot(ev.stages[5], s.stages[6], M({ hero: 6, start: 61000, takenAt: 60500, ...o }));
  assert.deepEqual([last({ team: 0 }), last({ team: 1, win: false }), last({ team: 1 })], ['side', 'loss', '']);
  s = E.applyMatches(ev, s, [M({ id: 20, hero: 6, team: 1, start: 61000, takenAt: 60500 })]).state;
  const v = E.viewOf(ev, s, 30);
  assert.ok(v.finished && v.side === 'mother');
  assert.equal(v.points, 100 + 4 * 250 + 150 + 30);
  assert.equal(code(() => E.claim(ev, s, 'title-mclusky', v.points)), 'points');
  assert.deepEqual(E.claim(ev, E.claim(ev, s, 'frame-brass', v.points), 'frame-brass', v.points).claimed, ['frame-brass']);
  assert.equal(E.bonusPoints(ev, [1, 7]), 40, 'не больше трёх сборок в день');
}

// ---------- мелочи сервера ----------
assert.equal(safeBack('https://randomlock.com/dev/event/?x=1#h'), 'https://randomlock.com/dev/event/?x=1');
assert.equal(safeBack('http://localhost:5173/event/'), 'http://localhost:5173/event/');
for (const bad of ['https://randomlock.com/', 'https://randomlock.com/dev', 'https://evil.example/dev/', 'https://randomlock.com.evil.example/dev/', 'javascript:alert(1)', null]) assert.equal(safeBack(bad), null, String(bad));
assert.deepEqual(parsePartial('[{"a":1},{"a":2},{"a"'), [{ a: 1 }, { a: 2 }]);
assert.deepEqual([parsePartial('[]'), parsePartial('[{"a":1}]'), parsePartial('[{"a"')], [[], [{ a: 1 }], []]);
const twelve = data.items.slice(0, 12).map((i) => i.id);
assert.ok(cleanTake({ hero: 15, items: twelve, source: 'random' }));
assert.equal(cleanTake({ hero: 15, items: twelve.slice(0, 11), source: 'random' }), null, 'рандом — всегда 12');
assert.ok(cleanTake({ hero: 15, items: twelve.slice(0, 6), source: 'casino' }));
assert.equal(cleanTake({ hero: 15, items: twelve.slice(0, 5), source: 'casino' }), null);
assert.equal(cleanTake({ hero: 15, items: [...twelve.slice(0, 11), twelve[0]], source: 'random' }), null, 'повторы');
assert.equal(cleanTake({ hero: '15', items: twelve, source: 'random' }), null);

// ---------- подпись Steam ----------
const ACC = 1710092569;
const steamParams = (returnTo, over = {}, acc = ACC) => {
  const id = 'https://steamcommunity.com/openid/id/' + toSteam64(acc);
  const p = { ns: 'http://specs.openid.net/auth/2.0', mode: 'id_res', op_endpoint: STEAM_OPENID, claimed_id: id, identity: id, return_to: returnTo, response_nonce: 'n', assoc_handle: 'h', signed: 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle', sig: 's', ...over };
  return new URLSearchParams(Object.entries(p).map(([k, v]) => ['openid.' + k, v]));
};
const RT = 'https://api.test/auth/steam/return?state=x';
const steamSays = (v) => async (url, o) => { assert.equal(url, STEAM_OPENID); assert.match(o.body, /openid\.mode=check_authentication/); return new Response(`ns:x\nis_valid:${v}\n`); };
assert.equal(new URL(steamLoginUrl(RT)).searchParams.get('openid.realm'), 'https://api.test');
assert.equal(await verifySteam(steamParams(RT), RT, { http: steamSays('true') }), ACC);
assert.equal(await verifySteam(steamParams(RT), RT, { http: steamSays('false') }), null, 'Steam не подтвердил');
const never = async () => assert.fail('до Steam дойти не должно');
for (const [name, over] of Object.entries({
  'чужой return_to': { return_to: 'https://evil.example/' }, 'чужой провайдер': { op_endpoint: 'https://evil.example/openid' },
  'чужой claimed_id': { claimed_id: 'https://evil.example/openid/id/76561199670358297' }, 'identity ≠ claimed_id': { identity: 'https://steamcommunity.com/openid/id/76561197960265729' },
  'claimed_id не подписан': { signed: 'signed,op_endpoint,identity,return_to,response_nonce,assoc_handle' }, 'отмена': { mode: 'cancel' },
})) assert.equal(await verifySteam(steamParams(RT, over), RT, { http: never }), null, name);
const dup = steamParams(RT); dup.append('openid.claimed_id', 'https://steamcommunity.com/openid/id/76561197960265729');
assert.equal(await verifySteam(dup, RT, { http: never }), null, 'повтор параметра');

// ---------- весь путь через fetch ----------
const API = 'https://api.test', SITE = 'https://randomlock.com', PAGE = SITE + '/dev/event/';
const DAY = 86400e3;
let now = Date.parse('2026-12-23T12:00:00Z');
const realNow = Date.now; Date.now = () => now;
let history = [], metas = [], upstream = 200, refusal = '', siteDown = false;
const HTTP = async (url, o) => {
  if (url === STEAM_OPENID) return steamSays('true')(url, o);
  if (url.endsWith('/data/en.json')) return siteDown ? new Response('', { status: 403 }) : Response.json(data);
  assert.match(o.headers['User-Agent'], /randomlock/, 'представляемся Deadlock API');
  if (upstream !== 200) return new Response(refusal, { status: upstream });
  if (url.endsWith('/match-history')) return Response.json(history);
  if (url.includes('/matches/metadata?')) { const ids = new URL(url).searchParams.get('match_ids').split(',').map(Number); return Response.json(metas.filter((m) => ids.includes(m.match_id))); }
  if (url.includes('/players/steam?')) return Response.json([{ personaname: 'Бегун <b>', avatarmedium: 'https://avatars.steamstatic.com/ab_medium.jpg' }]);
  assert.fail('неожиданный запрос ' + url);
};
const statsEnv = { DB: { prepare: () => ({ bind() { return this; } }), batch: async () => [{ results: [] }, { results: [] }] }, ADMIN_TOKEN: 'secret' }; // настоящий счётчик, база пустая
const env = { DB: memDB(), HTTP, STATS: { fetch: (url, init) => statsWorker.fetch(new Request(url, init), statsEnv) } };
const call = async (method, path, { token, body, origin = SITE } = {}) => {
  const r = await worker.fetch(new Request(API + path, { method, headers: { Origin: origin, ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body), redirect: 'manual' }), env);
  return { status: r.status, headers: r.headers, loc: r.headers.get('Location'), data: (r.headers.get('Content-Type') || '').includes('json') ? await r.json() : null };
};
const sha = async (s) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
async function begin(v) {
  const r = await call('GET', `/auth/steam?c=${await sha(v)}&back=${encodeURIComponent(PAGE)}`);
  assert.equal(r.status, 302);
  return new URL(r.loc).searchParams.get('openid.return_to');
}
async function steam(returnTo, acc = ACC) { return call('GET', returnTo.slice(API.length) + '&' + steamParams(returnTo, {}, acc)); }
async function login(acc = ACC, v = 'secret-' + acc) {
  const r = await steam(await begin(v), acc);
  assert.ok(r.loc.startsWith(PAGE + '#steam='), r.loc);
  return { code: r.loc.split('#steam=')[1], v };
}

assert.equal((await call('GET', '/auth/steam?c=short&back=' + PAGE)).status, 400);
assert.equal((await call('GET', `/auth/steam?c=${'a'.repeat(64)}&back=https://evil.example/`)).status, 400, 'открытого редиректа нет');
const rt = await begin('v0');
assert.equal((await call('GET', rt.slice(API.length) + '&openid.mode=cancel')).loc, PAGE + '#steam-error=cancel');
assert.equal((await steam(API + '/auth/steam/return?state=unknown')).status, 400, 'чужой state');
now += 11 * 60e3;
assert.equal((await steam(rt)).status, 400, 'вход устарел');

const one = await login();
assert.equal((await call('POST', '/auth/session', { body: { code: one.code, v: 'чужой' } })).status, 401, 'код без секрета вкладки бесполезен');
assert.equal((await call('POST', '/auth/session', { body: one })).status, 401, 'после неудачной попытки код сгорел');
const slow = await login(); now += 3 * 60e3;
assert.equal((await call('POST', '/auth/session', { body: slow })).status, 401, 'код живёт 2 минуты');
const ok = await login();
const token = (await call('POST', '/auth/session', { body: ok })).data.token;
assert.match(token, /^[0-9a-f]{64}$/);
assert.equal((await call('POST', '/auth/session', { body: ok })).status, 401, 'код одноразовый');
assert.ok(!JSON.stringify(env.DB.exec('SELECT * FROM sessions')).includes(token), 'в базе только отпечаток ключа');

assert.equal((await call('GET', '/me')).status, 401);
let r = await call('GET', '/me', { token });
assert.equal(r.data.user.steam64, toSteam64(ACC));
assert.equal(r.data.event.state, null);
assert.equal(r.headers.get('Access-Control-Allow-Origin'), SITE);
assert.equal((await call('GET', '/me', { token, origin: 'https://evil.example' })).headers.get('Access-Control-Allow-Origin'), null);

// ---------- сборка → матч → этап ----------
// реальный матч из фикстуры переносим во времени и на героя этапа 1
const P = pickPlayer(sample, ACC);
const realHero = data.heroes.find((h) => h.id === sample.players[0].hero_id);
const bought = [...new Set(playerEvents(P.events, realHero, new Map(data.items.map((i) => [i.id >>> 0, i]))).buys.map((b) => b.id))];
assert.ok(bought.length >= 12);
const HERO = 18;
const other = data.items.map((i) => i.id).filter((id) => !bought.includes(id));
const match = (id, start, o = {}) => ({ account_id: ACC, match_id: id, hero_id: HERO, player_team: 0, match_result: 0, start_time: Math.floor(start / 1000), match_duration_s: 1800, match_mode: 1, game_mode: 1, player_kills: 5, player_deaths: 2, player_assists: 9, net_worth: 30000, ...o });
const meta = (id) => ({ match_id: id, players: [{ account_id: ACC, items: P.events }] });

const path = `/event/${ev.id}`;
assert.equal((await call('GET', path)).data.user, null, 'без входа ивент можно смотреть');
assert.equal((await call('POST', path + '/choose', { body: { stage: 1, option: 'vyper' } })).status, 401);
assert.equal((await call('POST', path + '/choose', { token, body: { stage: 2, option: 'bebop' } })).data.error, 'stage');
r = await call('POST', path + '/choose', { token, body: { stage: 1, option: 'mo-krill' } });
assert.equal(r.data.state.stages[1].option, 'mo-krill');

now += 60e3;
const build = { hero: HERO, items: bought.slice(0, 12), skills: [0, 1, 2], source: 'random', mode: 'curve', invest: 'chaos' };
assert.equal((await call('POST', '/take', { token, body: { ...build, items: [1] } })).status, 400);
r = await call('POST', '/take', { token, body: build });
assert.equal(r.data.event.state.stages[1].option, 'mo-krill');
await call('POST', '/take', { token, body: build });
assert.equal(env.DB.exec('SELECT COUNT(*) AS n FROM takes')[0].n, 1, 'двойной клик — одна сборка');

now += 3600e3;
history = [
  match(103, now - 10 * 60e3, { match_mode: 3 }), // боты
  match(102, now - 20 * 60e3, { hero_id: 15 }), // другой герой, без сборки
  match(101, now - 40 * 60e3),
  match(100, now - 30 * DAY), // до первого входа
];
r = await call('POST', '/sync', { token });
assert.deepEqual([r.data.found, r.data.checked, r.data.waiting], [2, 0, 1], 'покупок в API ещё нет — матч ждёт');
r = await call('POST', '/sync', { token });
assert.equal(r.status, 429); assert.ok(r.data.nextSync > now);
metas = [meta(101)];
now += 6 * 60e3;
r = await call('POST', '/sync', { token });
assert.deepEqual(r.data.credited, [{ event: ev.id, stage: 1, match: 101, stars: 3 }]);
now += 6 * 60e3;
assert.deepEqual((await call('POST', '/sync', { token })).data.credited, [], 'повторно не засчитывается');

r = await call('GET', path, { token });
assert.equal(r.data.state.stages[1].stars, 3);
assert.equal(r.data.bonus, 10);
assert.equal((await call('POST', path + '/claim', { token, body: { reward: 'frame-brass' } })).status, 200, '250 + 10 хватает на 250');
assert.equal((await call('POST', path + '/claim', { token, body: { reward: 'badge-spring' } })).data.error, 'points');

// этап 2: играл, но не ту сборку — этап не засчитан, причина видна
await call('POST', path + '/choose', { token, body: { stage: 2, option: 'bebop' } });
now += 60e3;
await call('POST', '/take', { token, body: { ...build, hero: 15, items: other.slice(0, 12), source: 'casino', build: 77 } });
now += 3600e3;
history.unshift(match(104, now - 40 * 60e3, { hero_id: 15 })); metas.push(meta(104));
r = await call('POST', '/sync', { token });
assert.deepEqual([r.data.checked, r.data.credited.length], [1, 0]);
r = await call('GET', path, { token });
assert.equal(r.data.recent.length, 1);
assert.equal(E.whyNot(ev.stages[1], r.data.state.stages[2], { ...r.data.recent[0], counted: !!r.data.recent[0].counted }), 'build');

// статистика
r = (await call('GET', '/me/stats', { token })).data;
assert.deepEqual([r.all.matches, r.ours.matches, r.ours.wins, r.full.matches], [3, 1, 1, 1]);
assert.deepEqual([r.takes.builds, r.takes.heroes, r.heroes.length, r.heroes[0].hero_id], [2, 2, 1, HERO]);
assert.deepEqual(r.sources, [{ source: 'random', matches: 1, wins: 1 }]);
assert.equal(r.recent.length, 2); assert.equal(r.recent[1].hit, 12);
assert.equal(r.user.nick, 'Бегун <b>');

// API недоступен: понятная ошибка, следующий раз — через паузу
now += 6 * 60e3; upstream = 503;
r = await call('POST', '/sync', { token });
assert.deepEqual([r.status, r.data.error], [502, 'upstream']);
// отказ 403: игрок скрыл матчи или API не пускает наш сервер — это разные причины, причина API видна в логах
upstream = 403;
for (const [body, code] of [['{"error":"The requested user is protected."}', 'protected'], ['{"error":"Requests like this one are blocked"}', 'blocked'], ['', 'blocked']]) {
  now += 6 * 60e3; refusal = body;
  const log = console.log, lines = []; console.log = (...a) => lines.push(a.join(' '));
  r = await call('POST', '/sync', { token });
  console.log = log;
  assert.deepEqual([r.status, r.data.error], [502, code]);
  assert.ok(lines.some((l) => l.includes('403') && l.includes(body)), 'причина в логах');
}
upstream = 200; refusal = '';
siteDown = true;
await assert.rejects(reference(HTTP, 'https://other.test/data/en.json'), { code: 'site' });
siteDown = false;

// Cron: проверяет сам, без кнопки
await call('POST', path + '/choose', { token, body: { stage: 2, option: 'lash' } });
now += 60e3;
await call('POST', '/take', { token, body: { ...build, hero: 31, items: [...bought.slice(0, 6), ...other.slice(0, 6)] } });
now += 3600e3;
history.unshift(match(105, now - 30 * 60e3, { hero_id: 31, match_result: 1 })); metas.push(meta(105));
await worker.scheduled({}, env);
r = await call('GET', path, { token });
assert.equal(r.data.state.stages[2].stars, 1, 'поражение, 6 из 12 — одна звезда');

// отзывы и админка
assert.equal((await call('POST', path + '/feedback', { token, body: { stage: 9, rating: 5 } })).status, 400);
assert.equal((await call('POST', path + '/feedback', { token, body: { stage: 1, rating: 4, text: ' Норм ' } })).status, 200);
await call('POST', path + '/feedback', { token, body: { stage: 1, rating: 5, text: 'Лучше' } });
assert.equal((await call('GET', '/admin' + path)).status, 401);
assert.equal((await call('GET', '/admin' + path, { token })).status, 401, 'ключ игрока админку не открывает');
assert.equal((await call('GET', '/admin' + path, { token: 'secre' })).status, 401);
{ // счётчик недоступен или не привязан — закрыто
  const keep = env.STATS;
  for (const s of [undefined, { fetch: async () => { throw new Error('down'); } }, { fetch: async () => new Response('', { status: 500 }) }]) { env.STATS = s; assert.equal((await call('GET', '/admin' + path, { token: 'secret' })).status, 401); }
  env.STATS = keep;
}
r = (await call('GET', '/admin' + path, { token: 'secret' })).data;
assert.deepEqual(r.feedback.map((f) => [f.stage, f.rating, f.text]), [[1, 5, 'Лучше']]);
assert.equal(r.players[0].done, 2); assert.ok(!('account_id' in r.players[0]), 'SteamID в сводку не отдаём');
assert.deepEqual(r.funnel.map((f) => f.n), [1, 1, 1, 1, 1, 0, 0]);
assert.deepEqual(r.stages.map((s) => [s.chosen, s.took, s.done, s.wins, s.full]).slice(0, 3), [[1, 1, 1, 1, 1], [1, 1, 1, 0, 0], [0, 0, 0, 0, 0]]);
assert.equal(r.stages[1].options.lash, 1); assert.deepEqual(r.sides, {});
assert.equal(r.sources.reduce((a, x) => a + x.takes, 0), r.heroes.reduce((a, x) => a + x.takes, 0));
assert.deepEqual([r.returned.n, r.signups.length], [1, 1]);
assert.equal(r.matches.find((x) => x.source === 'random').counted, 2);
{ // этап начат давно, сборку после выбора не брали
  const p = [{ account_id: 1, state: { stages: { 1: { option: 'vyper', chosenAt: 0 } }, claimed: [] } }, { account_id: 2, state: { stages: { 1: { option: 'vyper', chosenAt: 0, doneAt: 4 * 3600e3, stars: 1 } }, claimed: ['title-runner'] } }];
  const s = stageSummary(ev, p, new Map([[1, -5]]), 3 * DAY)[0];
  assert.deepEqual([s.chosen, s.took, s.done, s.stuck, s.hours, s.options.vyper], [2, 1, 1, 1, 4, 2]);
  assert.equal(claims(ev, p)[0].n, 1); assert.equal(median([3, 1, 2, 10]), 2.5);
}

// второй игрок не видит чужого; удаление стирает только свои данные
const two = (await call('POST', '/auth/session', { body: await login(ACC + 1) })).data.token;
assert.equal((await call('GET', '/me/stats', { token: two })).data.all.matches, 0);
assert.equal((await call('DELETE', '/me', { token })).status, 200);
assert.equal((await call('GET', '/me', { token })).status, 401);
for (const t of ['users', 'sessions', 'takes', 'matches', 'progress', 'feedback', 'logins']) assert.equal(env.DB.exec(`SELECT COUNT(*) AS n FROM ${t} WHERE account_id = ${ACC}`)[0].n, 0, t);
assert.equal((await call('GET', '/me', { token: two })).status, 200);
await call('POST', '/auth/logout', { token: two });
assert.equal((await call('GET', '/me', { token: two })).status, 401, 'после выхода ключ не работает');
assert.equal((await call('GET', '/nope')).status, 404);

Date.now = realNow;
console.log('OK: API (вход Steam, сборки, матчи, статистика, ивент, Cron, удаление данных) и движок ивента');
