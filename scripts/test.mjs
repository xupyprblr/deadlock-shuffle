// Быстрая проверка логики рандомайзера на реальном снимке данных.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { roll, DEFAULTS, encodeResult, decodeResult, rollSkillOrder, rng, ultIndexOf, rollHeroFor, scoreBuild, meterPos, VERDICTS, MAX_ACTIVE, PHASES } from '../public/js/random.js';
const stats = JSON.parse(await readFile(new URL('../public/data/stats.json', import.meta.url), 'utf8'));

const data = JSON.parse(await readFile(new URL('../public/data/ru.json', import.meta.url), 'utf8'));
const plain = JSON.parse(JSON.stringify(data)); // без подкрутки — для сравнения
const { attachTune } = await import('../public/js/normalize.js');
let tune = null;
try { tune = JSON.parse(await readFile(new URL('../public/data/tune.json', import.meta.url), 'utf8')); } catch {}
attachTune(data, tune);
const bySlug = Object.fromEntries(data.items.map((i) => [i.slug, i]));

function deep(i, seen = new Set()) {
  for (const s of i.from) if (!seen.has(s)) { seen.add(s); if (bySlug[s]) deep(bySlug[s], seen); }
  return seen;
}

const variants = [
  { ...DEFAULTS },
  { ...DEFAULTS, mode: 'balanced' },
  { ...DEFAULTS, mode: 'mono' },
  { ...DEFAULTS, tiers: [3, 4] },
  { ...DEFAULTS, actives: 2 },
  { ...DEFAULTS, actives: 4 },
  { ...DEFAULTS, actives: 0 },
  { ...DEFAULTS, order: 'pseudo' },
  { ...DEFAULTS, order: 'pseudo', mode: 'balanced', actives: 3 },
  { ...DEFAULTS, order: 'pseudo', mode: 'mono' },
  { ...DEFAULTS, order: 'chaos' },
  { ...DEFAULTS, order: 'curve' },
  { ...DEFAULTS, order: 'curve', mode: 'balanced', actives: 4 },
  { ...DEFAULTS, order: 'curve', mode: 'mono' },
  { ...DEFAULTS, order: 'phases' },
  { ...DEFAULTS, order: 'phases', mode: 'balanced', actives: 4 },
];

let n = 0;
for (const opts of variants) {
  for (let k = 0; k < 400; k++) {
    const res = roll(data, opts, 'seed' + k);
    n++;
    assert.equal(res.build.length, 12, 'полная сборка');
    assert.equal(new Set(res.build.map((i) => i.slug)).size, res.build.length, 'без повторов');
    for (const a of res.build) for (const b of res.build) if (a !== b) assert.ok(!deep(a).has(b.slug), `компонент в сборке: ${a.name} + ${b.name}`);
    assert.ok(res.build.every((i) => opts.tiers.includes(i.tier)), 'тиры');
    for (const i of res.build) assert.ok(!res.hero.banned.includes(i.slug), `${res.hero.name} не может купить ${i.name}`);
    const other = rollHeroFor(rng('h' + k), data, opts, res.build, res.hero.id);
    if (other) for (const i of res.build) assert.ok(!other.banned.includes(i.slug), `смена героя: ${other.name} не может купить ${i.name}`);
    const act = res.build.filter((i) => i.active).length;
    assert.ok(act <= MAX_ACTIVE, 'не больше 4 активок');
    assert.ok(res.actives >= 0 && res.actives <= MAX_ACTIVE, 'цель активок 0–4');
    if (opts.mode === 'chaos') assert.equal(act, res.actives, `активок ровно ${res.actives}`);
    if (typeof opts.actives === 'number') assert.equal(res.actives, opts.actives, 'фиксированное число активок');
    const sc = scoreBuild(res.build, stats.heroes[res.hero.id]);
    if (sc) { const zone = Math.min(4, Math.floor(meterPos(sc.mean * 10) / 20)); assert.equal(['troll', 'challenge', 'risky', 'solid', 'meta'][zone], sc.verdict, `шкала: ${sc.mean} п.п.`); }
    if (sc) assert.ok(sc.chance >= 12 && sc.chance <= 62 && sc.realChance >= 25 && sc.realChance <= 75 && ['meta', 'solid', 'risky', 'challenge', 'troll'].includes(sc.verdict), 'оценка');
    if (opts.mode === 'mono') assert.equal(new Set(res.build.map((i) => i.cat)).size, 1, 'моно-категория');
    if (opts.mode === 'balanced') {
      const c = {}; for (const i of res.build) c[i.cat] = (c[i.cat] || 0) + 1;
      assert.ok(Math.max(...Object.values(c)) - Math.min(...Object.values(c)) <= 1, 'баланс категорий');
    }
    if (opts.order === 'curve' && opts.tiers.length === 4) {
      // «Баланс рандом»: дешёвый старт, дорогое в конце; вход в слот 2 — максимум 800, в слоты 1–5 нет 6400
      const entry = (i) => (i.from.length ? Math.min(...i.from.map((sl) => (bySlug[sl] ? bySlug[sl].cost : i.cost))) : i.cost);
      assert.ok(entry(res.build[0]) <= 800, `баланс: слот 1 — ${res.build[0].name}`);
      assert.ok(entry(res.build[1]) <= 800, `баланс: слот 2 — ${res.build[1].name}`);
      for (let i = 0; i < 5; i++) assert.ok(res.build[i].tier < 4, `баланс: 6400 в слоте ${i + 1}`);
      if (res.build[5].tier === 4) assert.ok(entry(res.build[5]) <= 3200, `баланс: слот 6 — 6400 без компонента (${res.build[5].name})`);
      // слоты 1, 5, 6: предмет, у которого есть подходящий апгрейд на тир выше, должен быть показан апгрейдом
      for (const [idx, max] of [[0, 2], [4, 3], [5, 4]]) {
        const it = res.build[idx];
        if (it.tier + 1 > max) continue;
        const others = res.build.filter((x) => x !== it);
        const canUp = data.items.some((u) => u.tier === it.tier + 1 && u.from.includes(it.slug) && u.active === it.active && (opts.mode === 'chaos' || u.cat === it.cat) && !res.hero.banned.includes(u.slug) && !others.some((o) => o.slug === u.slug || deep(u).has(o.slug) || deep(o).has(u.slug)) && !(u.active && others.filter((o) => o.active).length >= 4));
        assert.ok(!canUp, `баланс: слот ${idx + 1} — ${it.name} можно было показать апгрейдом`);
      }
      // в «Все в один» дешёвые предметы категории блокируют часть своих же апгрейдов — дорогих в конце может быть меньше
      assert.ok(res.build.slice(8).filter((i) => i.tier === 4).length >= (opts.mode === 'mono' ? 2 : 3), 'баланс: в конце дорогие предметы');
    }
    if (opts.order === 'phases') {
      for (let i = 1; i < 12; i++) assert.ok(res.build[i - 1].cost <= res.build[i].cost, 'по фазам: цены по возрастанию');
      for (const ph of PHASES) for (let i = ph.from; i < ph.to; i++) assert.ok(ph.tiers.includes(res.build[i].tier), `фаза ${ph.key}: тир ${res.build[i].tier} в слоте ${i + 1}`);
    }
    // порядок прокачки: каждая способность ровно 4 раза
    const cnt = [0, 0, 0, 0]; res.skills.forEach((s) => cnt[s]++);
    assert.deepEqual(cnt, [4, 4, 4, 4]);
    // ульта открывается только после трёх базовых способностей
    const u = ultIndexOf(res.hero);
    const firstUlt = res.skills.indexOf(u);
    for (let a = 0; a < 4; a++) if (a !== u) assert.ok(res.skills.indexOf(a) < firstUlt, `ульта раньше базовой (${res.hero.name})`);
    // ссылка восстанавливает тот же результат
    const back = decodeResult(encodeResult(res), data);
    assert.equal(back.hero.id, res.hero.id);
    assert.deepEqual(back.build.map((i) => i.id), res.build.map((i) => i.id));
    assert.deepEqual(back.skills, res.skills);
  }
}
// реальные запреты из игры
const hero = (n) => data.heroes.find((h) => h.name === n);
const nameOf = (s) => bySlug[s] && bySlug[s].name;
assert.ok(hero('Abrams').banned.map(nameOf).includes('Extra Charge'), 'Abrams: Extra Charge');
assert.ok(hero('Abrams').banned.map(nameOf).includes('Rapid Recharge'), 'Abrams: Rapid Recharge');
assert.ok(hero('Deadman Danny').banned.length >= 5, 'Danny: хедшот-предметы запрещены');
// новые герои с устаревшим флагом in_development на месте
for (const n of ['Violet', 'Baba']) assert.ok(hero(n), `${n} в пуле`);

// Sprint Boots -> Enduring Speed
const es = data.items.find((i) => i.name === 'Enduring Speed');
assert.ok(es.from.includes(data.items.find((i) => i.name === 'Sprint Boots').slug), 'Enduring Speed собирается из Sprint Boots');

// код сборки для игры: читается обратно, предметы и прокачка на месте
{
  const { encodeBuildCode, decodeBuildCode, MAX_BYTES } = await import('../public/js/buildcode.js');
  for (let k = 0; k < 200; k++) {
    const res = roll(data, DEFAULTS, 'g' + k);
    const code = encodeBuildCode({ heroId: res.hero.id, name: 'Shuffle · ' + res.hero.name, desc: 'https://example.com/?b=' + 'x'.repeat(80), categories: [{ name: 'Порядок покупки 1→12', items: res.build.map((i) => i.id) }], abilityOrder: res.skills, abilityIds: res.hero.abilities.map((a) => a.id) });
    const d = decodeBuildCode(code);
    assert.equal(d.heroId, res.hero.id);
    assert.deepEqual(d.categories[0].items, res.build.map((i) => i.id >>> 0));
    assert.equal(d.changes.length, 16);
    assert.equal(d.changes.filter((c) => c.type === 2).length, 4, '4 открытия');
    assert.ok(atob(code).length < MAX_BYTES);
  }
  for (const h of data.heroes) assert.equal(h.abilities.filter((a) => a.id).length, 4, `id способностей: ${h.name}`);
}

// процент и вердикт растут вместе
{
  const rank = { troll: 0, challenge: 1, risky: 2, solid: 3, meta: 4 };
  const xs = [];
  for (let k = 0; k < 2000; k++) { const r = roll(data, DEFAULTS, 'v' + k); const sc = scoreBuild(r.build, stats.heroes[r.hero.id]); if (sc) xs.push(sc); }
  xs.sort((a, b) => a.chance - b.chance);
  for (let i = 1; i < xs.length; i++) assert.ok(rank[xs[i].verdict] >= rank[xs[i - 1].verdict], `шанс ${xs[i].chance} при вердикте ${xs[i].verdict} ниже ${xs[i - 1].verdict}`);
}

// затар одного цвета: без нужных герою категорий оценка не бывает «мета»
{
  let n = 0;
  for (let k = 0; k < 600; k++) {
    const r = roll(data, { ...DEFAULTS, mode: 'mono' }, 'm' + k);
    const sc = scoreBuild(r.build, stats.heroes[r.hero.id]);
    if (!sc) continue;
    n++;
    assert.ok(sc.gaps.length >= 1 && sc.penalty > 0, `моно без штрафа: ${r.hero.name}`);
    assert.ok(sc.chance < 55, `моно ${r.hero.name}: ${sc.chance}%`);
  }
  assert.ok(n > 300, 'моно-оценки посчитаны');
}

// прокачка: Extra Charge / Rapid Recharge в первых 4 слотах → первым открывается умение с зарядами
{
  const { skillsFor } = await import('../public/js/random.js');
  let checked = 0;
  for (let k = 0; k < 3000 && checked < 80; k++) {
    const r = roll(data, DEFAULTS, 'ec' + k);
    if (!r.build.slice(0, 4).some((i) => i.slug === 'upgrade_extra_charge' || i.slug === 'upgrade_rapid_recharge')) continue;
    const c = r.hero.abilities.map((a, i) => ({ a, i })).filter((x) => !x.a.ult && x.a.charge !== undefined);
    if (!c.length) continue;
    checked++;
    const best = Math.min(...c.map((x) => x.a.charge));
    assert.ok(c.some((x) => x.a.charge === best && x.i === r.skills[0]), `${r.hero.name}: первым не умение с зарядами`);
  }
  assert.ok(checked > 10, 'нашлись крутки с Extra Charge в начале: ' + checked);
  // полный рандом прокачки не подкручивается
  const h = data.heroes.find((x) => x.tune && x.tune.s);
  assert.deepEqual(skillsFor(rng('z'), h, [], { ...DEFAULTS, order: 'chaos' }), rollSkillOrder(rng('z'), 4, ultIndexOf(h)));
  // псевдо: первое открытие чаще всего совпадает с типичным для героя
  let hit = 0, n = 0;
  for (const hero of data.heroes.filter((x) => x.tune && x.tune.s)) {
    const s = hero.tune.s, first = [0, 1, 2, 3].sort((a, b) => s[a * 4] - s[b * 4])[0];
    for (let k = 0; k < 20; k++) { n++; if (skillsFor(rng(hero.id + ':' + k), hero, [], DEFAULTS)[0] === first) hit++; }
  }
  assert.ok(hit / n > 0.5, `типичное первое умение: ${(hit / n * 100).toFixed(0)}%`);
}

// короткие ссылки: команда из 6 игроков упаковывается и распаковывается без потерь
{
  const { packSlots, unpackSlots } = await import('../public/js/random.js');
  for (let k = 0; k < 200; k++) {
    const slots = [];
    for (let j = 0; j < 6; j++) {
      const opts = { ...DEFAULTS, order: ['curve', 'pseudo', 'chaos'][j % 3], mode: ['chaos', 'balanced', 'mono'][(j + k) % 3], lane: j % 2 === 0 };
      slots.push({ res: roll(data, opts, 'pk' + k + ':' + j), order: opts.order, mode: opts.mode });
    }
    const code = packSlots(slots, data);
    assert.ok(code && code.length <= 200, 'короткая ссылка команды: ' + (code && code.length));
    const back = unpackSlots(code, data);
    assert.equal(back.length, 6);
    back.forEach((b, j) => {
      assert.equal(b.res.hero.id, slots[j].res.hero.id);
      assert.deepEqual(b.res.build.map((i) => i.id), slots[j].res.build.map((i) => i.id));
      assert.deepEqual(b.res.skills, slots[j].res.skills);
      assert.equal(b.order, slots[j].order); assert.equal(b.mode, slots[j].mode);
      assert.equal(b.res.lane ? b.res.lane.css : null, slots[j].res.lane ? slots[j].res.lane.css : null);
    });
  }
  assert.ok(data.items.every((i) => typeof i.k === 'number'), 'у всех предметов постоянный номер k');
  assert.equal(unpackSlots('мусор', data), null);
}

// детерминизм сида
assert.deepEqual(roll(data, DEFAULTS, 'abc').build.map((i) => i.id), roll(data, DEFAULTS, 'abc').build.map((i) => i.id));
assert.equal(rollSkillOrder(rng('x')).length, 16);

const ex = roll(data, DEFAULTS, 'demo');
// псевдо-рандом: дешёвые в среднем раньше, но не строго
let early = 0, inversions = 0;
for (let k = 0; k < 300; k++) {
  const b = roll(data, { ...DEFAULTS, order: 'pseudo' }, 'p' + k).build;
  early += b.slice(0, 4).reduce((a, i) => a + i.cost, 0) / 4 - b.slice(8).reduce((a, i) => a + i.cost, 0) / 4;
  for (let i = 1; i < 12; i++) if (b[i - 1].cost > b[i].cost) inversions++;
}
assert.ok(early < 0, 'псевдо: в начале дешевле, чем в конце');
assert.ok(inversions > 0, 'псевдо: порядок не строго по цене');

// скрытая подкрутка псевдо-рандома
if (tune) {
  const withTune = data.heroes.filter((h) => h.tune && h.tune.w.size).length;
  assert.ok(withTune >= data.heroes.length - 3, `подкрутка есть почти у всех героев (${withTune}/${data.heroes.length})`);
  // полный рандом от подкрутки не зависит — те же сборки, что и без неё
  for (let k = 0; k < 200; k++) {
    const o = { ...DEFAULTS, order: 'chaos' };
    assert.deepEqual(roll(data, o, 'c' + k).build.map((i) => i.id), roll(plain, o, 'c' + k).build.map((i) => i.id), 'полный рандом не изменился');
  }
  // псевдо-рандом заметно чаще выдаёт «родные» герою предметы, но остаётся разнообразным
  const fit = (o) => {
    let s = 0, n = 0; const seen = new Set();
    for (let k = 0; k < 1500; k++) { const r = roll(data, o, 'f' + k); for (const i of r.build) { s += Math.log(r.hero.tune.w.get(i.id >>> 0) || 1); n++; seen.add(r.hero.id + ':' + i.id); } }
    return { avg: s / n, variety: seen.size };
  };
  const a = fit({ ...DEFAULTS, order: 'chaos' }), b = fit({ ...DEFAULTS, order: 'pseudo' });
  assert.ok(b.avg > a.avg + 0.3, `псевдо ближе к герою (${b.avg.toFixed(2)} против ${a.avg.toFixed(2)})`);
  assert.ok(b.variety > a.variety * 0.75, `псевдо остаётся разнообразным (${b.variety} против ${a.variety})`);
  // дорогой предмет может выпасть в 1–2 слот
  let t4 = 0; for (let k = 0; k < 1000; k++) if (roll(data, { ...DEFAULTS, order: 'pseudo' }, 't' + k).build.slice(0, 2).some((i) => i.tier === 4)) t4++;
  assert.ok(t4 > 30 && t4 < 400, `T4 в 1–2 слоте: ${t4} из 1000`);
}

// карточки предметов: есть почти у всех, тексты без HTML
for (const lang of ['ru', 'en']) {
  const tips = JSON.parse(await readFile(new URL(`../public/data/tips.${lang}.json`, import.meta.url), 'utf8'));
  const have = data.items.filter((i) => tips.items[i.id >>> 0]).length;
  assert.ok(have >= data.items.length * 0.9, `tips.${lang}: карточки у ${have} из ${data.items.length}`);
  for (const t of Object.values(tips.items)) for (const sec of t.sections) assert.ok(!/[<>]/.test(sec.text), `tips.${lang}: HTML в тексте`);
}

console.log(`OK: ${n} роллов. Пример: ${ex.hero.name} / ${ex.build.map((i) => i.name).join(', ')}`);
await import("./test-match.mjs");

// Новогодние предметы The Broker: купить их нельзя, в рандомайзер они попадать не должны; страница lab/broker.html
{
  const { isShopItem } = await import('../public/js/normalize.js');
  const item = { type: 'upgrade', shopable: true, item_slot_type: 'spirit', item_tier: 1, cost: 800, shop_image_webp: 'https://x/images/items/spirit/a.webp' };
  assert.ok(isShopItem(item), 'обычный предмет — товар');
  assert.ok(!isShopItem({ ...item, shop_image_webp: 'https://x/images/items/seasonal/christmas/a.webp' }), 'сезонный предмет — не товар');
  const broker = JSON.parse(await readFile(new URL('../public/data/broker.json', import.meta.url), 'utf8'));
  assert.equal(broker.items.length, 67, 'новогодних предметов 67');
  for (const i of broker.items) {
    assert.ok(!bySlug[i.slug], `${i.en} попал в рандомайзер`);
    assert.ok(i.en && i.ru && ['ru', 'en'].every((l) => broker.tips[l][i.id].sections.some((s) => s.text)), `${i.slug}: нет названия или описания`);
    await readFile(new URL('../public/' + i.icon, import.meta.url));
  }
  // кнопка на главной живёт до конца 26 декабря по Москве
  const { brokerLink } = await import('../public/js/brokerlink.js');
  assert.ok(brokerLink('ru', Date.parse('2026-12-26T23:59:00+03:00')).includes('lab/broker.html'), 'кнопка брокера видна 26 декабря');
  assert.equal(brokerLink('ru', Date.parse('2026-12-27T00:00:00+03:00')), '', 'кнопка брокера пропала 27 декабря');
  console.log('OK: новогодние предметы — 67, в рандомайзер не попадают');
}
