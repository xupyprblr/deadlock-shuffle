// Комнаты Vibelock (аркада): сервер сам считает дуэль, игроки шлют только нажатия клавиш и поворот камеры.
// Если игроки соединились напрямую, комната нужна только для знакомства: бой считает браузер ведущего (game.js).
// Адрес: wss://…/vibelock/<код>, один код — одна комната на двоих и один Durable Object. В базу ничего не пишется.
// Правила боя — public/js/vibelock-sim.js, тот же файл работает в браузере. Локально комнаты держит api/dev-ws.mjs.
import { room, wireJSON, TICK } from '../public/js/vibelock-sim.js';
import { room as room62 } from './vibelock-sim62.js';

// Сервер один на оба сайта, а версия игры у них может быть разной: комната считает бой по версии того, кто вошёл первым.
// 6 — игра 6.2 (основной сайт), 70 — игра 7.0 (dev). TICK и wireJSON у них одинаковые.
const ENGINES = { 6: room62, 70: room };

export const ROOM_CODE = /^[a-z0-9]{10}$/;
const REJOIN = 30e3; // сколько матч ждёт пропавшего игрока
const SILENT = 12e3; // в бою: игрок шлёт ping раз в 1,8 с
const ASLEEP = 90e3; // в лобби: вкладку свернули, чтобы отправить ссылку, и браузер будит её раз в минуту
const IDLE = 15 * 60e3; // комната без боя закрывается: открытая комната расходует бесплатное время Durable Objects
const BACKLOG = 300; // сообщений без подтверждения, ~15 с боя: дальше соединение считаем забитым
const MAX_MESSAGE = 4096;
const BUDGET = 260, REFILL = .19; // запас сообщений и пополнение за мс

// Итог попытки соединиться напрямую — в лог Worker (Cloudflare → randomlock-api → Observability): без адресов, кодов комнат и ключей игроков
const word = (v) => (typeof v === 'string' ? v.replace(/[^a-z+]/g, '').slice(0, 24) : '');
function logLine(d) {
  if (!d || (d.k !== 'ok' && d.k !== 'no')) return;
  console.log(JSON.stringify({ vibelock: d.k === 'ok' ? 'direct' : 'server', why: word(d.why), my: word(d.my), his: word(d.his), ice: word(d.ice), ms: Number.isFinite(d.ms) ? Math.round(d.ms) : 0 }));
}

export class Room {
  constructor(times = {}) {
    this.t = { rejoin: REJOIN, silent: SILENT, asleep: ASLEEP, idle: IDLE, ...times };
    this.players = [null, null]; this.keys = [null, null]; this.timeouts = [null, null];
    this.match = null; this.played = false; this.clock = null; this.watch = null;
  }

  // ws — серверный конец WebSocket: send, close, addEventListener
  connect(ws) {
    const p = { ws, slot: -1, seen: Date.now(), last: Date.now(), budget: BUDGET, sent: 0, got: 0, closed: false };
    ws.addEventListener('message', (e) => this.onMessage(p, e.data));
    ws.addEventListener('close', () => this.onClose(p));
    ws.addEventListener('error', () => this.onClose(p));
    p.hello = setTimeout(() => { if (p.slot < 0) this.drop(p); }, this.t.silent); // подключился и молчит
  }

  transmit(p, m) {
    if (!p || p.closed) return;
    try { p.ws.send(wireJSON(m)); p.sent++; } catch { this.onClose(p); }
  }
  send(t, m) { this.transmit(this.players[t], m); }
  drop(p) {
    if (p.closed) return;
    try { p.ws.close(1000, ''); } catch {}
    this.onClose(p);
  }

  onMessage(p, text) {
    if (p.closed) return;
    const now = Date.now();
    p.budget = Math.min(BUDGET, p.budget + (now - p.last) * REFILL) - 1; p.last = p.seen = now;
    if (typeof text !== 'string' || text.length > MAX_MESSAGE || p.budget < 0) return this.drop(p);
    let m; try { m = JSON.parse(text); } catch { return this.drop(p); }
    if (!m || typeof m !== 'object') return;
    if (p.slot < 0) return m.op === 'join' ? this.join(p, m) : this.drop(p);
    if (m.op === 'leave') { this.leave(p.slot, 'giveup'); return this.drop(p); }
    if (m.op === 'ping') {
      if (!Number.isFinite(m.ts)) return;
      if (Number.isFinite(m.got)) p.got = Math.min(m.got, p.sent);
    }
    // игроки договариваются о прямом соединении (WebRTC): сервер только передаёт, и только до боя
    if (m.op === 'rtc') { logLine(m.d); if (!this.match.active()) this.send(1 - p.slot, { op: 'rtc', d: m.d }); return; }
    this.match.receive(p.slot, m);
    this.tune();
  }

  join(p, m) {
    if (typeof m.session !== 'string' || !/^[a-f0-9]{32}$/.test(m.session) || !Object.hasOwn(ENGINES, m.version)) { this.transmit(p, { op: 'reject' }); return this.drop(p); }
    const back = this.keys.indexOf(m.session), t = back >= 0 ? back : this.keys.indexOf(null);
    if (t < 0) { this.transmit(p, { op: 'reject' }); return this.drop(p); }
    if (this.match && this.version !== m.version) { this.transmit(p, { op: 'reject', why: 'version' }); return this.drop(p); }
    const old = this.players[t]; // тот же игрок вернулся раньше, чем закрылось старое соединение
    if (old) { this.players[t] = null; this.transmit(old, { op: 'taken' }); this.drop(old); if (!this.match.active()) this.match.status(t, false); }
    p.slot = t; this.players[t] = p; this.keys[t] = m.session;
    clearTimeout(p.hello); clearTimeout(this.timeouts[t]);
    this.send(t, { op: 'id', t });
    if (!this.match) {
      this.version = m.version;
      this.match = ENGINES[m.version](0, (i, x) => this.send(i, x), 1);
      this.match.status(1 - t, false);
      this.busy = Date.now();
      this.watch = setInterval(() => this.check(), 2000);
    }
    this.match.status(t, true);
    if (back < 0) this.match.receive(t, { op: 'pick', type: m.type });
    this.tune();
  }

  onClose(p) {
    if (p.closed) return;
    p.closed = true; clearTimeout(p.hello);
    const t = p.slot;
    if (t < 0 || this.players[t] !== p) return;
    this.players[t] = null;
    if (!this.match.active()) return this.leave(t, 'left');
    this.match.status(t, false);
    this.timeouts[t] = setTimeout(() => this.leave(t, 'timeout'), this.t.rejoin);
  }

  // Игрок ушёл насовсем. До первого боя место просто освобождается, после — комната закрывается, как в оригинале.
  leave(t, reason) {
    if (!this.keys[t]) return;
    if (this.match.active()) this.match.award(1 - t, reason);
    const p = this.players[t];
    this.players[t] = null; this.keys[t] = null; clearTimeout(this.timeouts[t]);
    if (p) p.slot = -1;
    if (!this.played && this.keys[1 - t]) return this.match.status(t, false);
    this.send(1 - t, { op: 'left' });
    this.close();
  }

  close() {
    clearInterval(this.clock); clearInterval(this.watch);
    this.clock = this.watch = this.match = null; this.played = false;
    for (let i = 0; i < 2; i++) {
      clearTimeout(this.timeouts[i]);
      const p = this.players[i]; this.players[i] = this.keys[i] = null;
      if (p) this.drop(p);
    }
  }

  check() {
    const now = Date.now();
    const silent = this.match?.active() ? this.t.silent : this.t.asleep;
    for (const p of [...this.players]) if (p && (now - p.seen > silent || p.sent - p.got > BACKLOG)) this.drop(p);
    if (!this.match) return;
    if (this.match.active()) this.busy = now;
    else if (now - this.busy > this.t.idle) { this.send(0, { op: 'idle' }); this.send(1, { op: 'idle' }); this.close(); }
  }

  // Часы боя идут только во время боя: 60 шагов в секунду, пропуск не больше 0,3 с
  tune() {
    const on = !!this.match?.active();
    if (on === !!this.clock) return;
    if (!on) { clearInterval(this.clock); this.clock = null; return; }
    this.played = true;
    let prev = performance.now(), pool = 0;
    this.clock = setInterval(() => {
      const now = performance.now(); pool += Math.min(.3, (now - prev) / 1000); prev = now;
      while (pool >= TICK && this.match?.active()) { this.match.step(); pool -= TICK; }
      this.tune();
    }, 8);
  }
}

// Durable Object: объявлен в wrangler.toml, создаётся рядом с тем, кто первым открыл комнату.
export class VibelockRoom {
  constructor() { this.room = new Room(); }
  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    this.room.connect(server);
    return new Response(null, { status: 101, webSocket: client });
  }
}
