#!/usr/bin/env node
// Новогодние предметы The Broker (22.12.2026) -> public/data/broker.json, страница lab/broker.html
//
//   node scripts/broker.mjs --game <клон SteamDatabase/GameTracking-Deadlock> [--client 6938]
//
// Свойства и картинки — из Deadlock API, английские тексты — из файлов игры (в API у этих предметов
// нет ни названий, ни описаний), русские — из scripts/broker.ru.json. Запускается вручную, не в CI.
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { API, buildTips, normalizeItem, isSeasonalItem } from '../public/js/normalize.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opt = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const GAME = opt('--game');
const CLIENT = opt('--client', '6938');
if (!GAME) { console.error('Нужен --game <путь к GameTracking-Deadlock>'); process.exit(1); }
// служебные двойники: предмет-заглушка у жертвы White Elephant и уже разбитые яйца
const TWINS = ['upgrade_white_elephant_gift', 'upgrade_six_geese_a_laying_hatched'];
const EXTRA = { upgrade_popgun: 'launch', upgrade_to_all_a_good_night: 'sleep', upgrade_mistletoe: 'rescue', upgrade_shake_the_globe: 'allies' };

const getJson = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const short = (slug) => slug.replace(/^upgrade_/, '');

const tok = {};
for (const f of ['citadel_main', 'citadel_attributes', 'citadel_mods', 'citadel_christmas_items']) {
  const s = await readFile(path.join(GAME, `game/citadel/resource/localization/${f}/${f}_english.txt`), 'utf8');
  for (const m of s.matchAll(/^\s*"([^"]+)"\s+"((?:[^"\\]|\\.)*)"/gm)) tok[m[1].toLowerCase()] = m[2].replace(/\\"/g, '"');
}
const vdata = await readFile(path.join(GAME, 'game/citadel/pak01_dir/scripts/abilities.vdata'), 'utf8');
const ru = JSON.parse(await readFile(path.join(root, 'scripts/broker.ru.json'), 'utf8'));
// у этих свойств в файлах игры нет подписи
const NO_LABEL = { KnockUpDuration: ['Knock-Up Duration', 's'], TriggerRadius: ['Trigger Radius', 'm'] };
// иконка термина в тексте (icons/properties/*.svg) и русские слова, по которым он узнаётся
const PROP = 'https://assets-bucket.deadlock-api.com/assets-api-res/icons/icons/properties/';
const TERMS = [
  ['BonusWeaponDamage', /^доп\. урон от оружия$/, 'damage_bullet_color'],
  ['WeaponDamage', /^урон\S* от оружия$/, 'damage_bullet_color'],
  ['BulletDamage', /^урон\S* от пуль$/, 'damage_bullet_color'],
  ['SpiritDamage', /^спиритическ\S+ урон\S*$/, 'damage_magic_color'],
  ['MeleeDamage', /^урон\S* в ближнем бою$/, 'melee'],
  ['FireRate', /^скорострельност\S+$/, 'fire_rate'],
  ['MoveSpeed', /^скорост\S+ передвижения$/, 'move_speed'],
  ['BulletResist', /^сопротивляемост\S+ пулям$/, 'armor_bullet_color'],
  ['SpiritResist', /^сопротивляемост\S+ спиритизму$/, 'armor_spirit_color'],
  ['SlowResistance', /^сопротивляемост\S+ замедлению$/, 'condition_slow'],
  ['Slow', /^(замедл\S+)$/, 'condition_slow'],
  ['Stun', /^оглуш\S+$/, 'condition_stun'],
  ['Immobilize', /^обездвиж\S+$/, 'condition_immobilize'],
  ['Spirit', /^спиритическ\S+ мощ\S+$/, 'spirit'],
  ['CombatBarrier', /^барьер$/, 'armor_alt'],
  ['Regen', /^восстановление здоровья$/, 'health_regen'],
  ['Heal', /^(лечит\S*|лечени\S*)$/, 'heal'],
  ['Heals', /^$/, 'heal'],
  ['Healing', /^$/, 'heal'],
  ['MaxHealth', /^макс\. здоровь\S+$/, 'health'],
  ['Health', /^полного здоровья$/, 'health'],
  ['AbilityCooldown', /^растёт перезарядка$/, 'cooldown'],
];
const POST_RU = { s: ' сек.', m: ' м', 'm/s': ' м/с', ' min': ' мин' };

const raw = {};
for (const [lang, l] of [['en', 'english'], ['ru', 'russian']]) {
  raw[lang] = (await getJson(`${API}/items/by-type/upgrade?language=${l}&client_version=${CLIENT}`))
    .filter((i) => isSeasonalItem(i) && i.shopable && !TWINS.includes(i.class_name));
}

function fill(it, lang) {
  const slug = it.class_name, props = it.properties || {};
  for (const [k, p] of Object.entries(props)) {
    if (p.label || p.postvalue_label) continue;
    const key = p.loc_token_override || k, t = key.toLowerCase();
    const post = tok[`${t}_postfix`] ?? (NO_LABEL[key] || [])[1] ?? p.postfix ?? '';
    const label = tok[`${t}_postvalue_label`] || tok[`${t}_label`] || (NO_LABEL[key] || [])[0] || '';
    p.label = lang === 'ru' ? ru.labels[key] || label : label;
    p.postfix = lang === 'ru' ? POST_RU[post] ?? post : post;
    if ((tok[`${t}_prefix`] || p.prefix || '').match(/^\+|s:sign/)) p.prefix = '{s:sign}';
    else if (tok[`${t}_prefix`] === '-') p.prefix = '-';
  }
  const value = (k) => { if (!props[k]) throw new Error(`${slug}: нет свойства ${k}`); return String(props[k].value).replace('.', lang === 'ru' ? ',' : '.'); };
  // термины с иконкой, как в игре: [[Ключ|слова]] (в русском тексте — по словам внутри **…**)
  const term = (k) => `[[${k}|${tok['inlineattribute_' + k.toLowerCase()] || k}]]`;
  const texts = lang === 'ru'
    ? ru.items[short(slug)].slice(1).map((s) => s.replace(/\n/g, '<br>').replace(/\{(\w+)\}/g, (_, k) => value(k))
      .replace(/\*\*(.+?)\*\*/g, (m, w) => { const t = TERMS.find(([, re]) => re.test(w)); return t ? `[[${t[0]}|${w}]]` : m; }))
    : [`${slug}_desc`, ...(EXTRA[slug] ? [`${slug}_${EXTRA[slug]}_desc`] : [])].map((k) => tok[k]
      .replace(/<span class="diminish">([\s\S]*?)<\/span>/g, '~~$1~~')
      .replace(/\{g:citadel_inline_attribute:'(\w+)'\}/g, (_, k2) => term(k2))
      .replace(/\{s:ability_status\}/g, '')
      .replace(/\{s:(\w+)\}/g, (_, k2) => value(k2)));
  const secs = it.tooltip_sections.filter((s) => s.section_type !== 'innate').flatMap((s) => s.section_attributes);
  if (secs.length !== texts.length) throw new Error(`${slug}: блоков ${secs.length}, текстов ${texts.length}`);
  secs.forEach((s, k) => { s.loc_string = texts[k].replace(/<\/span>( ?)<span class="highlight">|\*\*( )\*\*/g, ' '); }); // соседние выделения — одним, иначе tipText склеит слова
  it.name = lang === 'ru' ? ru.items[short(slug)][0] : tok[slug];
}

// Картинки — к себе, как в sync.mjs --icons
async function mirror(url) {
  const rel = decodeURIComponent(new URL(url).pathname).split('/assets-api-res/')[1];
  const dir = path.join(root, 'public/icons'), file = path.resolve(dir, rel || '');
  if (!rel || !file.startsWith(dir + path.sep) || !/\.(webp|png|svg)$/i.test(file)) throw new Error(`Странная картинка: ${url}`);
  try { await access(file); } catch {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, Buffer.from(await r.arrayBuffer()));
  }
  return 'icons/' + rel;
}

const tips = {};
for (const lang of ['en', 'ru']) { raw[lang].forEach((i) => fill(i, lang)); tips[lang] = buildTips(raw[lang], raw[lang], lang); }

const icons = [];
const ref = async (u) => { if (!u) return -1; const p = await mirror(u); if (!icons.includes(p)) icons.push(p); return icons.indexOf(p); };
for (const all of Object.values(tips)) for (const t of Object.values(all)) {
  const pack = async (rows) => { for (const r of rows) r[0] = await ref(r[0]); };
  await pack(t.innate);
  for (const s of t.sections) { await pack(s.small); await pack(s.big); if (s.cd) s.cd[0] = await ref(s.cd[0]); }
}
const items = [];
for (const it of raw.en) {
  const n = normalizeItem(it);
  const at = vdata.indexOf(`\n\t${it.class_name} = `);
  const body = vdata.slice(at, vdata.indexOf('\n\t}', at));
  const flags = [];
  if (body.includes('m_bChristmasBrokerOfferedToOnePlayerPerTeam = true')) flags.push('one');
  if (body.includes('m_bChristmasBrokerOfferedToTrailingTeamOnly = true')) flags.push('trailing');
  if (body.includes('m_bChristmasBrokerDisabledInStreetBrawl = true')) flags.push('nobrawl');
  items.push({ id: n.id >>> 0, slug: n.slug, cat: n.cat, tier: n.tier, active: n.active, icon: await mirror(n.icon), flags, en: it.name, ru: raw.ru.find((r) => r.id === it.id).name });
}
items.sort((a, b) => a.tier - b.tier || a.cat.localeCompare(b.cat) || a.en.localeCompare(b.en));
const terms = {};
for (const [k, , f] of TERMS) terms[k] = await mirror(`${PROP}${f}.svg`);
await mirror('https://assets-bucket.deadlock-api.com/assets-api-res/images/shop/corrupted_items/corrupted_negative_arrow1.webp');
for (const l of ['en', 'ru']) for (const m of JSON.stringify(tips[l]).matchAll(/\[\[(\w+)\|/g)) if (!terms[m[1]]) throw new Error(`нет иконки термина ${m[1]}`);
// Случайный минус: The Broker даёт каждому предмету один из этих, величина зависит от уровня
const penalties = (await getJson(`${API}/generic-data?client_version=${CLIENT}`)).corrupted_penalties.flatMap((p) => p.effects.filter((e) => e.display).map((e) => {
  const key = e.loc_token_override === 'StaminaRegenPercent' ? 'StaminaRegenPercent' : p.name, [post, label] = ru.penalties[key];
  return { v: e.bonus_per_tier.slice(1, 5), en: [e.postfix || '', e.label], ru: [post, label] };
}));
await writeFile(path.join(root, 'public/data/broker.json'), JSON.stringify({ v: 2, clientVersion: +CLIENT, icons, terms, penalties, items, tips }));
console.log(`broker.json: ${items.length} предметов, ${icons.length} иконок свойств`);
