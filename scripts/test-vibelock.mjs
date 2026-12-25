// Тест комнат Vibelock (api/vibelock.js) и расчёта дуэли без сети: node scripts/test-vibelock.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Room, ROOM_CODE } from '../api/vibelock.js';
import worker from '../api/worker.js';
import { startGame, timeStep } from '../public/js/vibelock-sim.js';
import { startGame as startGame62 } from '../api/vibelock-sim62.js';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (f, what, ms = 4000) => { const end = Date.now() + ms; while (!f()) { assert.ok(Date.now() < end, 'не дождались: ' + what); await wait(10); } };

// ---------- расчёт: бот против бота доигрывает матч ----------
for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7]]) {
  const g = startGame(a, b); let n = 0;
  while (g.win === -1 && n++ < 60 * 1200) { timeStep(g, [null, null]); g.fx = []; }
  assert.ok(g.win === 0 || g.win === 1, `матч ${a}/${b} не закончился`);
}

// ---------- комната ----------
class Wire { // оба конца соединения в одном объекте
  constructor(hall) { this.on = {}; this.log = []; this.open = true; hall.connect(this); }
  addEventListener(k, f) { this.on[k] = f; }
  send(t) { assert.ok(this.open); this.log.push(JSON.parse(t)); }
  close() { if (this.open) { this.open = false; this.on.close(); } }
  say(m) { this.on.message({ data: typeof m === 'string' ? m : JSON.stringify(m) }); }
  last(op) { return this.log.findLast((m) => m.op === op); }
}
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32);
const enter = (hall, session, type = 0, version = 70) => { const w = new Wire(hall); w.say({ op: 'join', version, session, type }); return w; };
const fight = (hall, a, b) => { a.say({ op: 'ready' }); b.say({ op: 'ready' }); assert.equal(a.last('start').round, b.last('start').round); assert.ok(hall.clock); };

{ // лобби: герои, третий лишний, вышедший до боя освобождает место
  const hall = new Room();
  const a = enter(hall, A, 2); assert.equal(a.last('id').t, 0); assert.deepEqual(a.last('room').present, [true, false]);
  let b = enter(hall, B, 3); assert.equal(b.last('id').t, 1); assert.equal(a.last('room').type, 2); assert.equal(a.last('room').other, 3);
  const c = enter(hall, C); assert.ok(c.last('reject') && !c.open);
  // знакомство для прямого соединения: сервер передаёт как есть и только сопернику
  a.say({ op: 'rtc', d: { k: 'hi' } }); assert.deepEqual(b.last('rtc').d, { k: 'hi' }); assert.ok(!a.last('rtc'));
  // вкладку перезагрузили: сопернику видно, что место на миг освободилось, и он знакомится заново
  const n = a.log.length, b1 = b; b = enter(hall, B, 3); assert.ok(!b1.open); assert.ok(a.log.slice(n).some((m) => m.op === 'room' && !m.present[1])); assert.deepEqual(a.last('room').present, [true, true]);
  b.say({ op: 'leave' }); assert.ok(!b.open && a.open); assert.deepEqual(a.last('room').present, [true, false]);
  b = enter(hall, C, 1); assert.equal(b.last('id').t, 1); assert.equal(a.last('room').other, 1);
  a.close(); assert.ok(b.open); assert.deepEqual(b.last('room').present, [false, true]);
  const back = enter(hall, A); assert.equal(back.last('id').t, 0);
  b.close(); back.close(); assert.equal(hall.watch, null); assert.equal(hall.match, null);
}
{ // бой: отсчёт, обрыв и возврат, сдача, реванш
  const hall = new Room();
  const a = enter(hall, A, 0), b = enter(hall, B, 1);
  fight(hall, a, b);
  await until(() => a.last('state')?.g.tick > 5, 'бой начался', 6000);
  b.close(); assert.equal(a.last('pause').waiting, true);
  const tick = a.last('state').g.tick; await wait(150); assert.equal(a.last('state').g.tick, tick, 'матч на паузе');
  const b2 = enter(hall, B, 1); assert.equal(b2.last('id').t, 1); assert.equal(b2.last('start').resume, true); assert.equal(a.last('pause').waiting, false);
  await until(() => a.last('state').g.tick > tick, 'матч продолжился');
  // движение считает сервер, координаты от игрока не принимаются
  const z = a.last('state').g.h[0].z, move = setInterval(() => a.say({ op: 'input', yaw: 0, pitch: 0, x: 0, z: 1, z0: 999 }), 100);
  await until(() => Math.abs(a.last('state').g.h[0].z - z) > 1, 'герой пошёл'); clearInterval(move);
  a.say({ op: 'rtc', d: 1 }); assert.ok(!b2.last('rtc'), 'в бою не передаём');
  // то же соединение открыли заново, старое ещё висит
  const a2 = enter(hall, A); assert.ok(a.last('taken') && !a.open); assert.equal(a2.last('id').t, 0); assert.ok(hall.match.active());
  a2.say({ op: 'giveup' }); assert.equal(b2.last('state').g.win, 1); assert.equal(b2.last('state').g.reason, 'giveup'); assert.equal(hall.clock, null, 'часы стоят после боя');
  a2.say({ op: 'rematch' }); assert.ok(b2.last('invite')); b2.say({ op: 'rematch' });
  fight(hall, a2, b2); assert.equal(a2.last('start').round, 2);
  a2.say({ op: 'leave' }); assert.equal(b2.last('state').g.win, 1); assert.ok(b2.last('left') && !b2.open); assert.equal(hall.watch, null);
}
{ // не вернулся вовремя — поражение; комната без боя закрывается; забитое соединение рвём
  const hall = new Room({ rejoin: 60 });
  const a = enter(hall, A), b = enter(hall, B); fight(hall, a, b);
  b.close(); await until(() => a.last('left'), 'победа по обрыву'); assert.equal(a.last('state').g.win, 0); assert.equal(a.last('state').g.reason, 'timeout');

  const quiet = new Room({ idle: 0 }), q = enter(quiet, A); await wait(5); quiet.check(); assert.ok(q.last('idle') && !q.open);

  const slow = new Room(), s1 = enter(slow, A), s2 = enter(slow, B); fight(slow, s1, s2);
  slow.players[0].sent = 1000; s2.say({ op: 'ping', ts: 1, got: 5 }); slow.check(); assert.ok(!s1.open && s2.open);
  s2.say({ op: 'leave' });
}
{ // на основном сайте игра 6.2, на dev 7.0: каждая комната считает по своей версии, смешать их нельзя
  const old = new Room(), o1 = enter(old, A, 7, 6), o2 = enter(old, B, 3, 6);
  assert.equal(o1.last('room').type, 0, 'в 6.2 героя 7 нет'); assert.equal(o1.last('room').other, 3);
  assert.equal(enter(new Room(), A, 7).last('room').type, 7, 'в 7.0 есть');
  fight(old, o1, o2); await until(() => o1.last('state')?.g.tick > 5, 'бой 6.2 идёт', 6000);
  assert.deepEqual(Object.keys(o1.last('state').g).sort(), Object.keys(JSON.parse(JSON.stringify(startGame62(0, 3)))).sort());
  o1.say({ op: 'leave' });
  const hall = new Room(), n1 = enter(hall, A), n2 = enter(hall, B, 1, 6);
  assert.equal(n2.last('reject').why, 'version'); assert.ok(!n2.open && n1.open); n1.close();
}
{ // мусор и флуд
  const hall = new Room();
  for (const bad of ['{', 'x'.repeat(5000), '{"op":"ready"}', '{"op":"join","version":5,"session":"' + A + '"}', '{"op":"join","version":6,"session":["' + A + '"]}']) { const w = new Wire(hall); w.say(bad); assert.ok(!w.open, bad.slice(0, 40)); }
  const w = enter(hall, A); w.say('null'); w.say('5'); w.say({ op: 'pick', type: 99 }); assert.ok(w.open); assert.equal(w.last('room').type, 0);
  for (let i = 0; i < 400 && w.open; i++) w.say({ op: 'ping', ts: 1 }); assert.ok(!w.open, 'флуд отключён');
}

// ---------- маршрут Worker ----------
const seen = [], env = { VIBELOCK: { idFromName: (n) => n, get: (id) => ({ fetch: async () => { seen.push(id); return new Response('ok'); } }) } };
const ask = (path, headers) => worker.fetch(new Request('https://x' + path, { headers }), env);
const ok = { Origin: 'https://randomlock.com', Upgrade: 'websocket' }, code = 'abcde12345';
assert.equal((await ask('/vibelock/' + code, ok)).status, 200); assert.deepEqual(seen, [code]);
assert.equal((await ask('/vibelock/' + code, { ...ok, Origin: 'https://evil.example' })).status, 403);
assert.equal((await ask('/vibelock/' + code, { Origin: ok.Origin })).status, 426);
assert.equal((await ask('/vibelock/ABC', ok)).status, 404);

// ---------- страница: CSP пускает к серверу комнат, встроенных скриптов нет ----------
const html = await readFile(new URL('../public/arcade/vibelock/index.html', import.meta.url), 'utf8');
const env2 = await readFile(new URL('../public/js/env.js', import.meta.url), 'utf8');
assert.ok(html.includes(env2.match(/'https:(\/\/randomlock-api[^']+)'/)[1].replace(/^/, 'wss:')), 'адрес сервера в CSP');
assert.ok(!/<script(?![^>]*src=)/.test(html) && !/\son\w+=/.test(html));
assert.ok(ROOM_CODE.test(code));
// всё, что страница берёт из расчёта боя, она импортирует (сборки нет, опечатка всплыла бы только в бою)
const sim = await readFile(new URL('../public/js/vibelock-sim.js', import.meta.url), 'utf8');
const game = await readFile(new URL('../public/arcade/vibelock/game.js', import.meta.url), 'utf8');
const imported = new Set(game.match(/import \{(.*?)\} from '..\/..\/js\/vibelock-sim.js'/)[1].split(','));
for (const [, name] of sim.matchAll(/^function (\w+)/gm)) {
  if (imported.has(name) || new RegExp(`function ${name}\\b|[^\\w.](const|let) ${name}\\b`).test(game)) continue;
  assert.ok(!new RegExp(`(^|[^\\w.'"$]|\\.\\.\\.)${name}\\(`, 'm').test(game), `game.js вызывает ${name}, но не импортирует`);
}
// ---------- статистика: счётчик разрешён в CSP, имена событий он примет, все причины «через сервер» подписаны в админке ----------
const { STATS_URL } = await import('../public/js/analytics.js');
const { parseHit } = await import('../stats/worker.js');
const { vibelockSection } = await import('../public/js/admin-vibelock.js');
assert.ok(html.includes(STATS_URL), 'адрес счётчика в CSP');
const asked = new Set();
const ui = { num: String, pct: String, avgNum: String, bars: () => '', tiles: () => '', columns: () => '', tot: (ev) => { asked.add(ev); return 1; }, dim: () => 1, perDay: () => [], days: 7 };
vibelockSection(ui);
for (const ev of asked) assert.ok(parseHit(JSON.stringify({ env: 'main', ev })), `счётчик не примет ${ev}`);
const reasons = game.match(/^const WHY=\{\n([\s\S]*?)\n\};/m)[1].match(/^ \w+/gm).map((k) => k.trim());
assert.ok(reasons.length > 5);
const sent = [...[...game.matchAll(/stat\('(\w+[a-z])'\)/g)].map((m) => m[1]), ...reasons.map((k) => 'why_' + k), 'why_none'];
for (const name of sent) assert.ok(asked.has('vl_' + name), `событие vl_${name} не показано в админке`);
console.log('OK: Vibelock — расчёт дуэли, комнаты (лобби, обрыв, возврат, сдача, реванш, флуд), маршрут');
