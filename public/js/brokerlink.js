// Кнопка на главной: страница новогодних предметов The Broker (lab/broker.html).
// Показываем до конца 26.12.2026 (МСК), дальше кнопка сама пропадает; страница в лаборатории остаётся.
const UNTIL = Date.parse('2026-12-27T00:00:00+03:00');
const TXT = {
  ru: { t: 'Новогодние предметы', sub: 'Все 67 подарков брокера' },
  en: { t: 'Holiday items', sub: 'All 67 Broker gifts' },
};

export function brokerLink(lang, now = Date.now()) {
  if (now >= UNTIL) return '';
  const x = TXT[lang === 'en' ? 'en' : 'ru'];
  return `<a class="bk-link" href="lab/broker.html" data-track="lab_open" data-track-v="broker_home"><img src="icons/images/items/seasonal/christmas/gingerbread_man.webp" alt="" width="36" height="36"><span><b>${x.t}</b>${x.sub}</span></a>`;
}
