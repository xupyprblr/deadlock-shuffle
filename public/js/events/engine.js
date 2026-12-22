// Движок ивентов: чистые функции без DOM, сети и часов. Одинаково работают на сервере (api/), в тестах и в демо-режиме страницы.
//
// Состояние игрока (state) — простой объект, на сервере хранится строкой JSON:
//   { v: 1, at, stages: { [id]: { option, chosenAt, match?, stars?, doneAt?, win?, full? } }, claimed: [id наград] }
// Матч (match), который принимает applyMatches:
//   { id, hero, team, start (мс), win, counted (сыграна сборка с сайта), full (затар собран целиком), takenAt (мс) }
export const STATE_V = 1;

export class EventError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const fail = (code) => { throw new EventError(code); };

export const newState = (now) => ({ v: STATE_V, at: now, stages: {}, claimed: [] });
const clone = (s) => JSON.parse(JSON.stringify(s));

export function isOpen(ev, now) {
  return (!ev.start || now >= Date.parse(ev.start)) && (!ev.end || now < Date.parse(ev.end));
}

export const stageOf = (ev, id) => ev.stages.find((s) => s.id === id) || null;
export const optionOf = (stage, key) => (stage && stage.options.find((o) => o.key === key)) || null;
const progressOf = (state, id) => (state && state.stages[id]) || null;

// Текущий этап — первый непройденный; null — ивент пройден целиком.
export function currentStage(ev, state) {
  return ev.stages.find((s) => !(progressOf(state, s.id) || {}).doneAt) || null;
}

// Выбрать спутника (или сторону в финале). Пока этап не пройден, выбор можно поменять — отсчёт начнётся заново.
export function choose(ev, state, stageId, key, now) {
  if (!isOpen(ev, now)) fail('closed');
  const cur = currentStage(ev, state);
  if (!cur || cur.id !== stageId) fail('stage');
  if (!optionOf(cur, key)) fail('option');
  const next = state ? clone(state) : newState(now);
  const had = progressOf(next, stageId);
  if (had && had.option === key) return next; // тот же выбор — время не сдвигаем
  next.stages[stageId] = { option: key, chosenAt: now };
  return next;
}

// ★ сыграл сборку с сайта, ещё ★ за победу, ещё ★ за полностью собранный затар
export const starsOf = (m) => 1 + (m.win ? 1 : 0) + (m.full ? 1 : 0);

// Подходит ли матч текущему выбору. Возвращает причину отказа или '' — подходит.
export function whyNot(stage, prog, m) {
  const opt = prog && optionOf(stage, prog.option);
  if (!opt) return 'choice';
  if (opt.heroes && !opt.heroes.includes(m.hero)) return 'hero';
  if (m.takenAt < prog.chosenAt) return 'early'; // сборку забрали до выбора спутника
  if (!m.counted) return 'build'; // играл не ту сборку
  if (opt.team !== undefined && m.team !== opt.team) return 'side';
  if (stage.final && !m.win) return 'loss';
  return '';
}

// Засчитать матчи. Один матч закрывает один этап; порядок — по времени начала.
export function applyMatches(ev, state, matches) {
  if (!state) return { state, credited: [] };
  const next = clone(state);
  const used = new Set(Object.values(next.stages).map((p) => p.match).filter(Boolean));
  const credited = [];
  const end = ev.end ? Date.parse(ev.end) : Infinity;
  for (const m of matches.slice().sort((a, b) => a.start - b.start)) {
    if (used.has(m.id) || m.start >= end) continue;
    const cur = currentStage(ev, next);
    if (!cur) break;
    const p = progressOf(next, cur.id);
    if (!p || whyNot(cur, p, m)) continue;
    const stars = starsOf(m);
    Object.assign(p, { match: m.id, hero: m.hero, stars, win: !!m.win, full: !!m.full, doneAt: m.start });
    used.add(m.id);
    credited.push({ stage: cur.id, match: m.id, stars });
  }
  return { state: next, credited };
}

export function stagePoints(ev, state) {
  return Object.values((state && state.stages) || {}).reduce((s, p) => s + (p.doneAt ? ev.starPoints[p.stars] || 0 : 0), 0);
}

// Бонус за сборки: counts — сколько новых сборок игрок забрал в каждый из дней.
export function bonusPoints(ev, counts) {
  if (!ev.bonus) return 0;
  return counts.reduce((s, n) => s + Math.min(n, ev.bonus.daily) * ev.bonus.points, 0);
}

export const sideOf = (ev, state) => {
  const last = ev.stages.find((s) => s.final);
  const p = last && progressOf(state, last.id);
  return p ? p.option : null;
};

export function claim(ev, state, rewardId, points) {
  const r = ev.track.find((x) => x.id === rewardId);
  if (!r) fail('reward');
  if (!state || points < r.at) fail('points');
  const next = clone(state);
  if (!next.claimed.includes(rewardId)) next.claimed.push(rewardId);
  return next;
}

// Всё, что нужно странице: этапы с состояниями, очки, трек.
export function viewOf(ev, state, bonus = 0) {
  const cur = currentStage(ev, state);
  const points = stagePoints(ev, state) + bonus;
  const stages = ev.stages.map((s) => {
    const p = progressOf(state, s.id);
    return { stage: s, prog: p, status: p && p.doneAt ? 'done' : cur && cur.id === s.id ? 'current' : 'locked' };
  });
  return {
    current: cur, stages, points, bonus,
    stars: stages.reduce((n, s) => n + ((s.prog && s.prog.stars) || 0), 0),
    finished: !cur, side: sideOf(ev, state),
    track: ev.track.map((r) => ({ ...r, status: state && state.claimed.includes(r.id) ? 'claimed' : points >= r.at ? 'ready' : 'locked' })),
  };
}
