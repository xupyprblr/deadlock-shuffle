// Админка, блок «Vibelock»: сколько играют, как соединяются и чем кончаются бои.
// События шлёт arcade/vibelock/game.js (stat): это простые итоги без разрезов, поэтому Worker счётчика выкатывать не нужно.
const HERO = ['Буксир', 'Искра', 'Вуаль', 'Звонарь', 'Таран', 'Егерь', 'Стриж', 'Фаза'];
const WHY = { self: 'Свой выбор', silent: 'Нет ответа', stun: 'VPN, провайдер', nat: 'Разные сети', slow: 'Не успели', none: 'Неизвестно' };
const SERVER_LIMIT = 540; // минут боя через сервер в сутки на бесплатном тарифе Cloudflare, оценка

// ui — помощники админки; tot(имя) — итог события за период, perDay([имена]) — по дням
export function vibelockSection({ num, pct, avgNum, bars, tiles, columns, tot, dim, perDay, days }) {
  const n = (name) => tot('vl_' + name);
  const direct = n('net_direct'), server = n('net_server'), net = direct + server;
  const bot = n('bot'), botWin = n('bot_win'), botEnd = botWin + n('bot_loss');
  const netEnd = n('net_end_guard') + n('net_end_giveup') + n('net_end_timeout');
  // про одну и ту же помеху каждый игрок говорит со своей стороны, поэтому складываем
  const why = { self: n('why_self') + n('why_peer'), stun: n('why_stun') + n('why_peerstun') };
  const minutes = n('server_min');
  return `<section class="ad-sec" id="vibelock">
    <h2>Vibelock</h2>
    ${tiles([
    ['Открыли игру', num(dim('pageview', 'page', 'vibelock')), 'просмотры страницы'],
    ['Бои с ботом', num(bot), `доиграли ${num(botEnd)}, побед ${pct(botWin, botEnd)}`],
    ['Сетевые бои', num(net), `доиграли ${num(netEnd)}, напрямую ${pct(direct, net)}`],
    ['Минуты через сервер', num(minutes), `в день ${avgNum(minutes / days)}, лимит около ${SERVER_LIMIT}`],
  ])}
    <div class="ad-grid2">
      ${columns(perDay(['vl_bot', 'vl_net_direct', 'vl_net_server']), 'Бои по дням')}
      <div><h3>Во что играют</h3>${bars([{ label: 'С ботом', n: bot }, { label: 'По сети', n: net }, { label: 'Тренировка', n: n('training') }])}
        <h3>С чего играют</h3>${bars([{ label: 'Компьютер', n: n('desktop') }, { label: 'Телефон', n: n('touch') }])}</div>
      <div><h3>Герои</h3>${bars(HERO.map((label, i) => ({ label, n: n('hero_' + i) })).sort((a, b) => b.n - a.n))}</div>
      <div><h3>Длина боя</h3>${bars([{ label: 'До 5 минут', n: n('len_0') }, { label: '5–10 минут', n: n('len_5') }, { label: '10–20 минут', n: n('len_10') }, { label: 'Больше 20', n: n('len_20') }])}</div>
      <div><h3>Как соединились</h3>${bars([{ label: 'Напрямую', n: direct }, { label: 'Через сервер', n: server }])}
        <h3>Почему через сервер</h3>${bars(Object.entries(WHY).map(([k, label]) => ({ label, n: why[k] ?? n('why_' + k) })))}
        <p class="muted">«Свой выбор» — в лобби выбрали «через сервер» или браузер не умеет напрямую. «VPN, провайдер» — сеть скрыла внешний адрес. «Разные сети» — роутеры или мобильный интернет не пропустили друг друга.</p></div>
      <div><h3>Чем кончаются сетевые бои</h3>${bars([{ label: 'Страж разрушен', n: n('net_end_guard') }, { label: 'Сдались', n: n('net_end_giveup') }, { label: 'Отключились', n: n('net_end_timeout') }])}</div>
    </div>
  </section>`;
}
