// Баннер розыгрыша в Telegram («Подвальный розыгрыш»): главная и «Казино билдов».
// Показываем до конца 31.12.2026 (МСК); крестик скрывает его на всех страницах (ключ с NS, dev не портит main).
import { NS } from './env.js';
import { track } from './analytics.js';

const GV = { url: 'https://t.me/podvalni_akrobat/1475', until: Date.parse('2027-01-01T00:00:00+03:00'), key: NS + 'ds:gv-2026' };
const TXT = {
  ru: { tag: 'Розыгрыш в Telegram', t: 'Подвальный розыгрыш', sub: '3 фирменные оверсайз-футболки. Победителей выберем на новогоднем стриме 31.12', btn: 'Участвовать', hide: 'Скрыть баннер' },
  en: { tag: 'Telegram giveaway', t: 'Basement giveaway', sub: '3 branded oversized tees. Winners drawn live on the New Year stream, Dec 31', btn: 'Join', hide: 'Hide banner' },
};
const CHAT = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/></svg>';

function hiddenByUser() { try { return localStorage.getItem(GV.key) === '1'; } catch { return false; } }

export function renderGiveaway(el, lang) {
  if (!el) return;
  const on = Date.now() < GV.until && !hiddenByUser();
  el.hidden = !on;
  if (!on) { el.innerHTML = ''; return; }
  const x = TXT[lang === 'en' ? 'en' : 'ru'];
  el.innerHTML = `
    <a class="gv-link" href="${GV.url}" target="_blank" rel="noopener" data-track="giveaway" data-track-v="tg">
      <img class="gv-img" src="img/giveaway/tees.webp" alt="" width="400" height="359" loading="lazy" decoding="async">
      <span class="gv-txt">
        <span class="gv-tag">${CHAT}${x.tag}</span>
        <b class="gv-t">${x.t}</b>
        <span class="gv-sub">${x.sub}</span>
      </span>
      <span class="gv-btn">${x.btn} →</span>
    </a>
    <button type="button" class="gv-x" aria-label="${x.hide}" title="${x.hide}">✕</button>`;
  if (!el.dataset.bound) {
    el.dataset.bound = '1';
    el.addEventListener('click', (e) => {
      if (!e.target.closest('.gv-x')) return;
      try { localStorage.setItem(GV.key, '1'); } catch {}
      el.hidden = true; el.innerHTML = '';
      track('giveaway_hide');
    });
  }
}
