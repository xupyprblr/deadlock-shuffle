// Сводка для админки: как идёт ивент и что заходит игрокам. Только чистый счёт, строки из базы собирает worker.js.
import { sideOf } from '../public/js/events/engine.js';

const HOUR = 3600e3, DAY = 86400e3;
const STUCK = 2 * DAY; // этап начат, но два дня без продвижения — считаем, что игрок застрял

export function median(list) {
  if (!list.length) return null;
  const s = list.slice().sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// players: [{ state, updated_at }], state — состояние движка.
// lastTake: Map account_id → время последней забранной сборки.
export function stageSummary(ev, players, lastTake, now) {
  return ev.stages.map((s) => {
    const r = { id: s.id, chosen: 0, took: 0, done: 0, wins: 0, full: 0, stuck: 0, hours: null, options: Object.fromEntries(s.options.map((o) => [o.key, 0])) };
    const hours = [];
    for (const p of players) {
      const st = p.state.stages[s.id];
      if (!st) continue;
      r.chosen++;
      if (st.option in r.options) r.options[st.option]++;
      if (st.doneAt) {
        r.took++; r.done++;
        if (st.win) r.wins++;
        if (st.full) r.full++;
        hours.push(Math.max(0, st.doneAt - st.chosenAt) / HOUR);
      } else {
        if ((lastTake.get(p.account_id) || 0) >= st.chosenAt) r.took++;
        if (now - st.chosenAt > STUCK) r.stuck++;
      }
    }
    r.hours = hours.length ? Math.round(median(hours) * 10) / 10 : null;
    return r;
  });
}

// Воронка по людям: каждая следующая ступень — часть предыдущей.
export function funnel(ev, players, counts) {
  const done = (n) => players.filter((p) => Object.values(p.state.stages).filter((s) => s.doneAt).length >= n).length;
  return [
    { key: 'signed', n: counts.users },
    { key: 'joined', n: players.length },
    { key: 'took', n: counts.took },
    { key: 'played', n: counts.played },
    { key: 'stage1', n: done(1) },
    { key: 'half', n: done(Math.ceil(ev.stages.length / 2)) },
    { key: 'finished', n: done(ev.stages.length) },
  ];
}

export function claims(ev, players) {
  return ev.track.map((t) => ({ id: t.id, n: players.filter((p) => p.state.claimed.includes(t.id)).length }));
}

export function sides(ev, players) {
  const out = {};
  for (const p of players) { const s = sideOf(ev, p.state); if (s) out[s] = (out[s] || 0) + 1; }
  return out;
}
