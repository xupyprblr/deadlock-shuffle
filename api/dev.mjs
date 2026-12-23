// Сайт и API для разработки одной командой: node api/dev.mjs → http://localhost:5173 (вместо npm run dev).
// Вместо Steam — своя страница: вводишь любой SteamID и «входишь» под ним. Матчи берутся из настоящего Deadlock API.
// База — файл .wrangler/api-dev.sqlite (удалить — начать с нуля). Ключ админки: dev.
import http from 'node:http';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from './worker.js';
import { memDB } from './memdb.mjs';
import { vibelockUpgrade } from './dev-ws.mjs';
import { parseSteamId, toSteam64 } from '../public/js/match.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SITE = join(ROOT, 'public');
const HOST = 'http://localhost:5173', FAKE = HOST + '/fake-steam';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
mkdirSync(join(ROOT, '.wrangler'), { recursive: true });
const STATS = { fetch: async (url, { headers }) => new Response('', { status: headers.Authorization === 'Bearer dev' ? 200 : 401 }) }; // вместо счётчика
const env = { DB: memDB(join(ROOT, '.wrangler/api-dev.sqlite')), STATS, STEAM_OPENID: FAKE, DATA_URL: HOST + '/data/en.json' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function fakeSteam(url, method) {
  if (method === 'POST') return new Response('ns:http://specs.openid.net/auth/2.0\nis_valid:true\n');
  const q = url.searchParams, account = parseSteamId(q.get('account'));
  if (!account) {
    const keep = [...q].filter(([k]) => k !== 'account').map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
    return new Response(`<!doctype html><meta charset="utf-8"><title>Вместо Steam</title><form>${keep}<p>Локальная замена Steam. SteamID или ссылка на профиль:</p><input name="account" size="50" autofocus> <button>Войти</button></form>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  const id = 'https://steamcommunity.com/openid/id/' + toSteam64(account);
  const back = new URL(q.get('openid.return_to'));
  const p = { ns: 'http://specs.openid.net/auth/2.0', mode: 'id_res', op_endpoint: FAKE, claimed_id: id, identity: id, return_to: back.href, response_nonce: new Date().toISOString() + 'dev', assoc_handle: '1', signed: 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle', sig: 'dev' };
  for (const [k, v] of Object.entries(p)) back.searchParams.set('openid.' + k, v);
  return new Response(null, { status: 302, headers: { Location: back.href } });
}

async function file(path) {
  let p = normalize(join(SITE, decodeURIComponent(path)));
  if (p !== SITE && !p.startsWith(SITE + sep)) return new Response('', { status: 403 });
  if (path.endsWith('/')) p = join(p, 'index.html');
  try { return new Response(await readFile(p), { headers: { 'Content-Type': (TYPES[extname(p)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-cache' } }); } catch { return new Response('404', { status: 404 }); }
}

async function answer(req, url, body) {
  if (url.pathname === '/fake-steam') return fakeSteam(url, req.method);
  const api = url.pathname.startsWith('/api/');
  if (!api && !url.pathname.startsWith('/auth/')) return file(url.pathname);
  if (api) url.pathname = url.pathname.slice(4);
  return worker.fetch(new Request(url, { method: req.method, headers: req.headers, body }), env);
}

http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await answer(req, new URL(HOST + req.url), req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks));
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).on('upgrade', vibelockUpgrade()).listen(5173, () => console.log(`Сайт и API: ${HOST} (вход без Steam, ключ админки: dev)`));
