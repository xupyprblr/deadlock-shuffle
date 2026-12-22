// Админка, блок «Ивент»: воронка, этапы, что забирают, отзывы. Данные — GET /admin/event/:id (api/worker.js)
// тем же ключом, что у счётчика, плюс отметки markOnce() из счётчика. Только dev и localhost, как и сам ивент.
import { apiOn, API_URL } from './account.js';
import { EVENTS, CURRENT_EVENT } from './events/index.js';

const ev = EVENTS[CURRENT_EVENT];
const SOURCE = { random: 'Рандом', team: 'Команда', casino: 'Казино' };
const MODE = { pseudo: 'псевдо', curve: 'баланс', chaos: 'полный', slot: 'автомат', box: 'лутбокс' };
const STEP = {
  signed: 'Вошли через Steam', joined: 'Выбрали спутника', took: 'Забрали сборку', played: 'Сыграли матч со сборкой',
  stage1: 'Прошли 1 этап', half: 'Прошли половину', finished: 'Прошли весь ивент',
};
const st = { data: null, err: '', heroes: new Map() };

export async function loadEvent(token) {
  if (!apiOn) return;
  st.err = '';
  try {
    if (!st.heroes.size) st.heroes = new Map((await fetch('../data/ru.json').then((r) => r.json())).heroes.map((h) => [h.id, h.name]));
    const r = await fetch(`${API_URL}/admin/event/${ev.id}`, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (r.status === 401) { st.data = null; st.err = 'Сервер ивента не принял ключ. Добавь в Cloudflare (randomlock-api → Settings → Variables and secrets) секрет ADMIN_TOKEN с тем же ключом, что у счётчика.'; }
    else if (!r.ok) st.err = `Сервер ивента ответил ошибкой ${r.status}.`;
    else st.data = await r.json();
  } catch { st.err = 'Нет связи с сервером ивента.'; }
}

// ui — помощники админки: esc, num, pct, bars, tiles; tot(имя) — итог события счётчика за выбранный период
export function eventSection({ esc, num, pct, bars, tiles, tot }) {
  if (!apiOn) return '';
  const d = st.data;
  const head = `<h2>Ивент «${esc(ev.title.ru)}»</h2>`;
  const site = `<div><h3>Страница ивента <small>люди, за период</small></h3>${bars([
    { label: 'Открыли страницу', n: tot('event_visit') }, { label: 'Открыли демо', n: tot('event_demo') },
    { label: 'Нажали «Войти через Steam»', n: tot('signin_click') }, { label: 'Вход удался', n: tot('signin_ok') }, { label: 'Вход не удался', n: tot('signin_fail') },
    { label: 'Дочитали историю', n: tot('event_story_end') }, { label: 'Закрыли историю раньше', n: tot('event_story_skip') },
    { label: 'Ушли в «Рандом»', n: tot('event_to_random') }, { label: 'Ушли в «Казино»', n: tot('event_to_casino') },
  ], { total: Math.max(tot('event_visit'), 1), empty: 'пока никто не заходил' })}</div>`;
  if (!d) return `<section class="ad-sec">${head}${st.err ? `<p class="ad-err">${esc(st.err)}</p>` : ''}<div class="ad-grid2">${site}</div></section>`;

  const opt = (s, key) => { const o = s.options.find((x) => x.key === key); return o.title ? o.title.ru : o.heroes.map((id) => st.heroes.get(id) || id).join(', '); };
  const rate = (id) => { const f = d.feedback.filter((x) => x.stage === id); return f.length ? `${(f.reduce((a, x) => a + x.rating, 0) / f.length).toFixed(1).replace('.', ',')} (${f.length})` : '—'; };
  const matches = d.matches.reduce((a, x) => ({ n: a.n + x.matches, counted: a.counted + x.counted, wait: a.wait + x.wait, lost: a.lost + x.lost }), { n: 0, counted: 0, wait: 0, lost: 0 });
  const notes = d.feedback.filter((f) => f.text);
  return `<section class="ad-sec">${head}
    <p class="muted">Всё, что ниже, кроме страницы ивента, считается за всё время.</p>
    ${st.err ? `<p class="ad-err">${esc(st.err)}</p>` : ''}
    ${tiles([['Игроков со Steam', num(d.users), `за сутки были ${num(d.activeDay)}`], ['Вернулись в другой день', num(d.returned.back), `${pct(d.returned.back, d.returned.n)} от забравших сборку`],
    ['Матчей со сборкой', num(matches.counted), `ждут данных ${num(matches.wait)}, потеряно ${num(matches.lost)}`], ['Прошли ивент', num(d.funnel.at(-1).n), `${pct(d.funnel.at(-1).n, d.users)} от вошедших`]])}
    <div class="ad-grid2">
      <div><h3>Путь игрока <small>% от вошедших</small></h3>${bars(d.funnel.map((f) => ({ label: STEP[f.key], n: f.n })), { total: d.users })}</div>
      ${site}
    </div>
    <h3>Этапы</h3>
    <div class="ad-table-wrap"><table class="ad-table">
      <thead><tr><th>Этап</th><th>Начали</th><th>Взяли сборку</th><th>Прошли</th><th>Победа</th><th>Полный затар</th><th>Часов до матча</th><th>Застряли</th><th>Оценка</th></tr></thead>
      <tbody>${d.stages.map((s) => `<tr><th>${s.id}. ${esc(ev.stages.find((x) => x.id === s.id).title.ru)}</th><td>${num(s.chosen)}</td><td>${num(s.took)}</td><td>${num(s.done)} · ${pct(s.done, s.chosen)}</td><td>${num(s.wins)}</td><td>${num(s.full)}</td><td>${s.hours == null ? '—' : esc(String(s.hours).replace('.', ','))}</td><td>${num(s.stuck)}</td><td>${rate(s.id)}</td></tr>`).join('')}
        <tr><th>Ивент целиком</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td>${rate(0)}</td></tr></tbody>
    </table></div>
    <p class="muted">«Часов до матча» — медиана от выбора спутника до зачётного матча. «Застряли» — больше двух дней на этапе без зачёта.</p>
    <div class="ad-grid2">
      <div><h3>Кого выбирают</h3>${d.stages.map((s) => { const cfg = ev.stages.find((x) => x.id === s.id); return `<h3><small>${s.id}. ${esc(cfg.title.ru)}</small></h3>${bars(Object.entries(s.options).map(([k, n]) => ({ label: opt(cfg, k), n })))}`; }).join('')}</div>
      <div><h3>Откуда берут сборки</h3>${bars(d.sources.map((x) => ({ label: [SOURCE[x.source] || x.source, MODE[x.mode] || x.mode].filter(Boolean).join(' · '), n: x.takes })))}
        <h3>Сборки: герои <small>топ-15</small></h3>${bars(d.heroes.map((h) => ({ label: String(st.heroes.get(h.hero_id) || h.hero_id), n: h.takes })))}
        <h3>Винрейт со сборкой</h3>${d.matches.map((x) => bars([{ label: `${SOURCE[x.source] || x.source}, матчей: ${num(x.counted)}`, n: x.wins }], { total: x.counted, empty: `${SOURCE[x.source] || x.source}: побед пока нет` })).join('') || '<p class="ad-empty">матчей пока нет</p>'}
        <h3>Забрали награду</h3>${bars(d.claims.map((c) => ({ label: ev.track.find((t) => t.id === c.id).name.ru, n: c.n })))}</div>
    </div>
    <h3>Отзывы</h3>
    ${notes.length ? `<ul class="ad-notes">${notes.map((f) => `<li><b>${num(f.rating)}/5</b> ${esc(f.stage ? `этап ${f.stage}` : 'ивент целиком')} · ${esc(f.nick || 'без ника')}<p>${esc(f.text)}</p></li>`).join('')}</ul>` : '<p class="ad-empty">пока нет</p>'}
  </section>`;
}
