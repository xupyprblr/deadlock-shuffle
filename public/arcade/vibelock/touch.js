// Сенсорное управление Vibelock: джойстик слева, обзор пальцем справа, кнопки вокруг огня, навыки внизу по центру.
// Кнопки нажимают те же клавиши, что и на компьютере, поэтому правила боя и сеть о телефоне не знают.
const ICON = {
  fire: '<circle cx="12" cy="12" r="7"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>',
  aim: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
  jump: '<path d="m5 13 7-8 7 8M5 20l7-8 7 8"/>',
  dash: '<path d="m4 5 7 7-7 7m9-14 7 7-7 7"/>',
  duck: '<path d="m5 5 7 8 7-8M4 19h16"/>',
  hit: '<path d="M6 11V7a2 2 0 0 1 4 0V5a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v7a6 6 0 0 1-6 6h-1a5 5 0 0 1-5-5zM10 7v4m4-4v4"/>',
  guard: '<path d="M12 3 4 6v6c0 5 4 8 8 9 4-1 8-4 8-9V6z"/>',
  load: '<path d="M20 12a8 8 0 1 1-3-6l3 2m0-5v5h-5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  up: '<path d="M12 20V5m-6 6 6-6 6 6"/>',
  shop: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  score: '<path d="M5 20V10m7 10V4m7 16v-7"/>',
};
const BUTTONS = [ // имя, подпись, клавиша
  ['fire', 'Огонь'], ['aim', 'Прицел'], ['jump', 'Прыжок', 'Space'], ['dash', 'Рывок', 'ShiftLeft'], ['duck', 'Присесть', 'KeyC'],
  ['hit', 'Удар', 'KeyQ'], ['guard', 'Блок', 'guard'], ['load', 'Перезарядка', 'KeyR'],
  ['menu', 'Меню', 'Escape'], ['up', 'Навыки', 'Tab'], ['shop', 'Лавка', 'KeyB'], ['score', 'Счёт', 'KeyH'],
  ['cast1', 'Навык 1', 'Digit1'], ['cast2', 'Навык 2', 'Digit2'], ['cast3', 'Навык 3', 'Digit3'], ['cast4', 'Навык 4', 'Digit4'],
];
const LOOK = 2.5; // палец проходит меньше пути, чем мышь

// game: look(dx, dy), fire(on), aim(), swapped() — парирование и шаг влево поменяны местами
export function setupTouch(game) {
  const body = document.body, root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = '<div id="stick" hidden><i></i></div>' + BUTTONS.map(([id, name]) =>
    `<button type="button" class="t-${id}${id.startsWith('cast') ? ' cast' : ''}" data-t="${id}" aria-label="${name}">${ICON[id] ? `<svg viewBox="0 0 24 24">${ICON[id]}</svg>` : ''}</button>`).join('')
    + '<div id="turn"><b>Поверни телефон</b><span>Дуэль идёт в горизонтальном экране</span></div>';
  document.getElementById('hud').after(root);
  // iPhone не даёт сайтам полный экран. Панели браузера там прячутся только от прокрутки пальцем, поэтому страницу можно
  // прокрутить (сама игра закреплена), а перед боем просим провести вверх. Без панелей совсем — запуск с экрана «Домой».
  const page = document.documentElement;
  const barred = !page.requestFullscreen && !page.webkitRequestFullscreen && matchMedia('(pointer:coarse)').matches
    && !navigator.standalone && !matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches;
  const gate = document.createElement('div');
  gate.id = 'gate'; gate.hidden = true;
  gate.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 21V4m-7 7 7-7 7 7"/></svg><b></b><span></span><button type="button" class="secondary">Играть так</button>'
    + '<small>Совсем без панелей: «Поделиться», затем «На экран “Домой”», и запускай игру оттуда.</small>';
  body.append(gate);
  if (barred) page.classList.add('scrolls');
  const portrait = () => innerHeight > innerWidth;
  const barsShown = () => barred && (portrait() || innerHeight < Math.min(screen.width, screen.height) * .88);
  let gateDone = null, gateFrom = 0, gateTimer = 0;
  function drawGate() {
    gate.classList.toggle('turn', portrait());
    gate.querySelector('b').textContent = portrait() ? 'Поверни телефон' : 'Проведи пальцем вверх';
    gate.querySelector('span').textContent = portrait() ? 'Дуэль идёт в горизонтальном экране' : 'Панели браузера спрячутся, и игра займёт весь экран';
  }
  function passGate() {
    clearTimeout(gateTimer);
    const done = gateDone; gateDone = null; gate.hidden = true; done?.();
  }
  gate.querySelector('button').onclick = passGate;
  addEventListener('resize', () => {
    if (!gateDone) return;
    drawGate(); gateFrom = scrollY;
    if (!barsShown()) { clearTimeout(gateTimer); gateTimer = setTimeout(() => { if (!barsShown()) passGate(); }, 350); }
  });
  // провели, а размер не изменился: значит, этот браузер панели не прячет, не держим игрока
  gate.addEventListener('touchend', () => {
    if (!gateDone || portrait() || Math.abs(scrollY - gateFrom) < 60) return;
    clearTimeout(gateTimer); gateTimer = setTimeout(passGate, 900);
  });
  const stick = root.querySelector('#stick'), knob = stick.firstChild;
  const code = (id) => { const c = BUTTONS.find((b) => b[0] === id)[2]; return c === 'guard' ? (game.swapped() ? 'KeyA' : 'KeyF') : c; };
  const key = (type, c) => document.dispatchEvent(new KeyboardEvent(type, { code: c, bubbles: true, cancelable: true }));
  const fingers = new Map();
  let moving = new Set();

  function steer(dx, dy) {
    const d = Math.hypot(dx, dy), now = new Set();
    if (d > 14) { // восемь направлений, как на клавиатуре
      const x = dx / d, y = dy / d;
      if (x > .38) now.add('KeyD'); if (x < -.38) now.add(game.swapped() ? 'KeyF' : 'KeyA');
      if (y < -.38) now.add('KeyW'); if (y > .38) now.add('KeyS');
    }
    for (const c of moving) if (!now.has(c)) key('keyup', c);
    for (const c of now) if (!moving.has(c)) key('keydown', c);
    moving = now;
    const k = Math.min(1, 46 / (d || 1));
    knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
  }
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const b = e.target.closest('button'), f = { x: e.clientX, y: e.clientY, id: b ? b.dataset.t : '' };
    if (b) {
      b.classList.add('on'); f.b = b;
      if (f.id === 'fire') game.fire(true); else if (f.id === 'aim') b.classList.toggle('lock', game.aim()); else key('keydown', code(f.id));
    } else if (e.clientX < innerWidth * .42 && ![...fingers.values()].some((o) => o.id === 'stick')) {
      f.id = 'stick'; stick.hidden = false; stick.style.left = f.x + 'px'; stick.style.top = f.y + 'px'; steer(0, 0);
    }
    fingers.set(e.pointerId, f);
    try { root.setPointerCapture(e.pointerId); } catch {}
  });
  root.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    if (f.id === 'stick') return steer(e.clientX - f.x, e.clientY - f.y);
    if (f.id && f.id !== 'fire' && !f.id.startsWith('cast')) return; // с огня и навыков можно сразу вести прицел
    game.look((e.clientX - f.x) * LOOK, (e.clientY - f.y) * LOOK); f.x = e.clientX; f.y = e.clientY;
  });
  const lift = (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    fingers.delete(e.pointerId);
    if (f.b) { f.b.classList.remove('on'); if (f.id === 'fire') game.fire(false); else if (f.id !== 'aim') key('keyup', code(f.id)); }
    if (f.id === 'stick') { steer(0, 0); stick.hidden = true; }
  };
  root.addEventListener('pointerup', lift);
  root.addEventListener('pointercancel', lift);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const t of ['touchstart', 'touchmove']) root.addEventListener(t, (e) => e.preventDefault(), { passive: false }); // без масштаба и ложных кликов

  const api = {
    on: false,
    reset() { // пауза, лавка, конец боя: клавиши игра уже отпустила сама
      fingers.clear(); moving = new Set(); stick.hidden = true;
      root.querySelectorAll('.on,.lock').forEach((b) => b.classList.remove('on', 'lock'));
    },
    // подсветка: что-то можно прокачать, рядом лавка
    hint(up, shop) { root.querySelector('.t-up').classList.toggle('hot', up); root.querySelector('.t-shop').classList.toggle('hot', shop); },
    barsShown,
    topLeft: () => root.querySelector('.t-score').offsetLeft, // левый край верхних кнопок
    // done — что запустить, когда панели браузера спрячутся (или сразу, если прятать нечего)
    gate(done) {
      if (!barsShown()) { done(); return; }
      gateDone = done; if (scrollY > innerHeight) scrollTo(0, 0); gateFrom = scrollY; drawGate(); gate.hidden = false;
    },
    fullscreen() {
      if (!api.on || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
      document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    },
  };
  const set = (on) => { if (on === api.on) return; api.on = on; body.classList.toggle('touch', on); };
  set(matchMedia('(pointer:coarse)').matches);
  addEventListener('pointerdown', (e) => set(e.pointerType !== 'mouse'), true); // ноутбук с сенсорным экраном: чем взялись, то и включаем
  return api;
}
