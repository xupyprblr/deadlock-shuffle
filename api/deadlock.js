// Запросы к Deadlock API и к справочнику нашего сайта. Держим ответы маленькими: на бесплатном тарифе Worker
// даётся 10 мс процессора на запрос, а история матчей активного игрока весит мегабайты.
export const DEADLOCK_API = 'https://api.deadlock-api.com/v1';
export const DATA_URL = 'https://randomlock.com/data/en.json';
const HISTORY_MAX = 300_000; // символов истории, ~500 последних матчей

const get = async (http, url) => {
  const r = await http(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`deadlock-api ${r.status}`);
  return r;
};

// История матчей, начавшихся после sinceMs. Ответ отсортирован от новых к старым, поэтому читаем поток
// только до нужного места и обрываем.
export async function matchHistory(http, base, account, sinceMs) {
  const r = await get(http, `${base}/players/${account}/match-history`);
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let text = '', done = false;
  const since = Math.floor(sinceMs / 1000);
  while (!done && text.length < HISTORY_MAX) {
    const x = await reader.read();
    done = x.done;
    text += dec.decode(x.value || new Uint8Array(), { stream: !done });
    // время последнего целого матча в прочитанном куске
    const at = text.lastIndexOf('"start_time":', text.lastIndexOf('}'));
    if (at >= 0 && parseInt(text.slice(at + 13, at + 28), 10) < since) break;
  }
  if (!done) reader.cancel().catch(() => {});
  return parsePartial(text).filter((m) => m.start_time >= since);
}

// Разобрать начало массива плоских объектов: всё после последнего целого объекта отбрасываем.
export function parsePartial(text) {
  const t = text.trim();
  if (!t || t === '[]') return [];
  if (t.endsWith(']')) return JSON.parse(t);
  const cut = t.lastIndexOf('}');
  return cut < 0 ? [] : JSON.parse(t.slice(0, cut + 1) + ']');
}

// Покупки и прокачка игрока в указанных матчах (только он сам, без остальных участников).
export async function matchItems(http, base, account, ids) {
  if (!ids.length) return [];
  const q = `match_ids=${ids.join(',')}&account_ids=${account}&only_filtered_players=true&include_player_items=true&limit=${ids.length}`;
  const rows = await (await get(http, `${base}/matches/metadata?${q}`)).json();
  return Array.isArray(rows) ? rows : [];
}

export async function steamProfile(http, base, account) {
  const rows = await (await get(http, `${base}/players/steam?account_ids=${account}`)).json();
  const p = Array.isArray(rows) && rows[0];
  if (!p) return null;
  const avatar = /^https:\/\/avatars\.steamstatic\.com\/[\w./-]+$/.test(p.avatarmedium || '') ? p.avatarmedium : null;
  return { nick: typeof p.personaname === 'string' ? p.personaname.slice(0, 64) : null, avatar };
}

// Справочник героев и предметов — тот же снимок, что у сайта. Храним в памяти Worker до часа.
let ref = null;
export async function reference(http, url) {
  if (ref && ref.url === url && Date.now() - ref.at < 3600e3) return ref;
  const d = await (await get(http, url)).json();
  ref = {
    url, at: Date.now(),
    itemsById: new Map(d.items.map((i) => [i.id >>> 0, i])),
    bySlug: new Map(d.items.map((i) => [i.slug, i])),
    heroes: new Map(d.heroes.map((h) => [h.id, h])),
  };
  return ref;
}
