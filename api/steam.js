// Вход через Steam (OpenID 2.0). Пароль игрок вводит только на сайте Steam, нам возвращается его SteamID64.
// Ключ Steam Web API не нужен. Документация: https://partner.steamgames.com/doc/features/auth
import { STEAM64_BASE } from '../public/js/match.js';

export const STEAM_OPENID = 'https://steamcommunity.com/openid/login';
const NS = 'http://specs.openid.net/auth/2.0';
const SELECT = 'http://specs.openid.net/auth/2.0/identifier_select';
const CLAIMED = /^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;
const MUST_SIGN = ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle'];

export function steamLoginUrl(returnTo, endpoint = STEAM_OPENID) {
  const q = new URLSearchParams({
    'openid.ns': NS, 'openid.mode': 'checkid_setup',
    'openid.return_to': returnTo, 'openid.realm': new URL(returnTo).origin,
    'openid.identity': SELECT, 'openid.claimed_id': SELECT,
  });
  return `${endpoint}?${q}`;
}

// Проверить ответ Steam. Возвращает account_id или null. returnTo — ровно тот адрес, который мы отправляли.
export async function verifySteam(params, returnTo, { endpoint = STEAM_OPENID, http = fetch } = {}) {
  const p = (k) => params.get('openid.' + k) || '';
  // повтор параметра — повод отказать: подпись могли проверить по одному значению, а прочитать другое
  const keys = [...params.keys()].filter((k) => k.startsWith('openid.'));
  if (new Set(keys).size !== keys.length) return null;
  if (p('ns') !== NS || p('mode') !== 'id_res' || p('op_endpoint') !== endpoint || p('return_to') !== returnTo) return null;
  const signed = p('signed').split(',');
  if (!MUST_SIGN.every((k) => signed.includes(k))) return null;
  const m = CLAIMED.exec(p('claimed_id'));
  if (!m || p('identity') !== p('claimed_id')) return null;
  // подпись проверяет сам Steam: отправляем ему те же поля обратно (и каждый ответ он подтверждает один раз)
  const body = new URLSearchParams();
  for (const k of keys) body.set(k, params.get(k));
  body.set('openid.mode', 'check_authentication');
  const r = await http(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  if (!r.ok || !/^is_valid:true$/m.test(await r.text())) return null;
  const id = BigInt(m[1]) - STEAM64_BASE;
  return id > 0n && id < 4294967296n ? Number(id) : null;
}
