// Референсы для арта ивента: достаёт модели из установленной Deadlock и снимает с каждой лист (8 видов на сером фоне).
//   npm i --no-save three
//   node events/under-the-apple/art/refs.mjs --cli "C:\путь\Source2Viewer-CLI.exe" [--vpk "…\citadel\pak01_dir.vpk"] [--only urn,patrons]
// Source2Viewer-CLI — бесплатная утилита: https://github.com/ValveResourceFormat/ValveResourceFormat/releases (cli-windows-x64).
// На выходе art/refs/event/<группа>/<имя>.png, модели — art/refs/event/_glb/. Папка art/refs/ в git не попадает: это файлы Valve.
// Повторный запуск пропускает готовое. Без --cli переснимает листы с уже выгруженных моделей (--force — все заново).
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url)), OUT = join(ROOT, 'art/refs/event'), GLB = join(OUT, '_glb');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ''; };
const FORCE = process.argv.includes('--force'), ONLY = arg('--only').split(',').filter(Boolean);

// группа → имя → модель. Пути сверены со списком файлов игры (GameTracking-Deadlock) 23.12.2026.
export const MODELS = {
  urn: { urn: 'props_gameplay/idol_urn/idol_urn', 'urn-hideout': 'hideout/hideout_item_urn' },
  patrons: {
    'hidden-king': 'npc/patron_amber/patron_amber', archmother: 'npc/patron_sapphire/patron_sapphire', 'archmother-body': 'npc/patron_sapphire/patron_sapphire_body',
    'shrine-king': 'npc/shrine_amber/shrine_amber', 'shrine-mother': 'npc/shrine_sapphire/shrine_sapphire',
  },
  heroes: {
    'mo-krill': 'heroes_staging/digger/digger', vyper: 'heroes_staging/viper/viper', bebop: 'heroes_staging/bebop/bebop', lash: 'heroes_wip/lash/lash', wraith: 'heroes_wip/wraith/wraith',
    harrow: 'heroes_wip/nurse/nurse', haze: 'heroes_staging/haze/haze', graves: 'heroes_wip/necro/necro', 'graves-hand': 'heroes_wip/necro/hand/necro_hand', geist: 'heroes_wip/geist/geist',
    viscous: 'heroes_staging/viscous/viscous', kelvin: 'heroes_staging/kelvin_v2/kelvin',
    // для групповых встреч (семейства)
    seven: 'heroes_staging/gigawatt_prisoner/gigawatt_prisoner', calico: 'heroes_staging/nano/nano_v2/nano', yamato: 'heroes_staging/yamato_v2/yamato',
    paige: 'heroes_wip/bookworm/bookworm', mcginnis: 'heroes_wip/mcginnis/mcginnis', baba: 'heroes_wip/baba/baba', dynamo: 'heroes_wip/dynamo/dynamo',
    victor: 'heroes_wip/frank/frank', mina: 'heroes_wip/vampirebat/vampirebat', vindicta: 'heroes_staging/hornet_v3/hornet', sinclair: 'heroes_staging/magician_v2/magician',
    ivy: 'heroes_wip/ivy/ivy', silver: 'heroes_wip/werewolf/werewolf', 'rat-king': 'heroes_wip/ratking/ratking', doorman: 'heroes_wip/doorman_v2/doorman',
  },
  props: {
    'soul-container': 'props_gameplay/soul_container/soul_container', 'street-lamp': 'props_street/street_lamp_01', hydrant: 'props_city/fire_hydrant', 'car-1': 'props_vehicles/classic_car_01_model',
    'oracle-building': 'architecture/building_oracle_01/building_oracle_01', 'oracle-sign': 'broadway/signs/sign_oracle_01', 'sewer-pipe-1': 'architecture/subway/subway_sewerpipe01', 'sewer-pipe-2': 'architecture/subway/subway_sewerpipe02',
    'street-grate': 'architecture/arch_factory/street_grate_main_256', 'lash-ring': 'gym/lashgym_ring', 'asylum-lamp': 'architecture/arch_asylum_01/arch_asylum_ceiling_lamp_01',
    mausoleum: 'architecture/arch_plaza_01/arch_plaza_01_mausoleum_01', 'mausoleum-stone': 'props_statues/grave_stone_mausoleum', tombstone: 'architecture/arch_plaza_01/arch_plaza_01_tombstone_01', 'church-stone': 'architecture/arch_church/church_gravestone_a',
    'park-lantern': 'park/park_lantern_01/park_lantern_01', 'ghost-man': 'npc/ghosts_passive/male_tall', 'ghost-lady': 'npc/ghosts_passive/lady_fancy', 'sewer-beast': 'npc/sewer_beast/sewer', 'soul-gem': 'particle/soul_gem',
  },
};

function findVpk() {
  const roots = ['C:/Program Files (x86)/Steam', 'C:/Program Files/Steam'];
  for (const r of [...roots]) { try { for (const m of readFileSync(join(r, 'steamapps/libraryfolders.vdf'), 'utf8').matchAll(/"path"\s+"([^"]+)"/g)) roots.push(m[1].replaceAll('\\\\', '/')); } catch {} }
  return roots.map((r) => join(r, 'steamapps/common/Deadlock/game/citadel/pak01_dir.vpk')).find(existsSync) || '';
}
function findChrome() {
  const w = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  return [process.env.CHROME, ...w.map((d) => join(d, 'Google/Chrome/Application/chrome.exe')), ...w.map((d) => join(d, 'Microsoft/Edge/Application/msedge.exe')), '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
}
const glbOf = (model) => join(GLB, 'models', model + '.glb');
function findGlb(model) { // у разных версий утилиты вложенность папок отличается, поэтому ищем и по имени
  if (existsSync(glbOf(model))) return glbOf(model);
  const name = model.split('/').at(-1) + '.glb', dir = model.split('/').at(-2);
  try { return readdirSync(GLB, { recursive: true }).map((f) => join(GLB, f)).find((f) => f.endsWith(sep + name) && f.includes(dir)) || ''; } catch { return ''; }
}

const PAGE = `<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const S = 640, COLS = 4, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(S * COLS, S * 2); r.toneMapping = THREE.NeutralToneMapping; r.setScissorTest(true);
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
for (const job of await (await fetch('/jobs')).json()) {
  let note = '', body = '';
  try {
    const { scene } = await new GLTFLoader().loadAsync('/glb/' + job.i + '/model.glb');
    const world = new THREE.Scene(); world.background = new THREE.Color(0x808080); world.environment = env; world.add(scene);
    const key = new THREE.DirectionalLight(0xffffff, 1.6); world.add(key);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene, true), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    if (box.isEmpty()) throw new Error('пустая модель');
    const cam = new THREE.PerspectiveCamera(24, 1, 0.001, 1e5);
    const shot = (cell, deg, at, radius, lift) => {
      const a = deg * Math.PI / 180, d = radius / Math.sin(cam.fov * Math.PI / 360) * 1.05;
      cam.position.set(at.x + Math.sin(a) * d, at.y + d * lift, at.z + Math.cos(a) * d); cam.lookAt(at);
      key.position.copy(cam.position).add(new THREE.Vector3(d * .4, d * .6, 0)); key.target.position.copy(at); key.target.updateMatrixWorld();
      const x = (cell % COLS) * S, y = cell < COLS ? S : 0; r.setViewport(x, y, S, S); r.setScissor(x, y, S, S); r.render(world, cam);
    };
    const full = size.length() / 2, head = mid.clone(); head.y = box.max.y - size.y * .13;
    for (let i = 0; i < 4; i++) {
      shot(i, i * 90, mid, full, .12);
      if (job.hero) shot(4 + i, i * 90, head, size.y * .17, .05); else shot(4 + i, 45 + i * 90, mid, full, .45);
    }
    body = r.domElement.toDataURL('image/png');
  } catch (e) { note = String(e && e.message || e); }
  await fetch('/done/' + job.i + '?note=' + encodeURIComponent(note), { method: 'POST', body });
}
await fetch('/end', { method: 'POST' });
</script>`;

async function shoot(jobs) {
  const chrome = findChrome();
  if (!chrome) throw new Error('Не нашёл Chrome или Edge. Укажи путь в переменной CHROME.');
  const three = join(ROOT, 'node_modules/three');
  if (!existsSync(three)) throw new Error('Нет three: npm i --no-save three');
  const profile = mkdtempSync(join(tmpdir(), 'refs-'));
  let left = jobs.length, child;
  await new Promise((ok, fail) => {
    const idle = () => fail(new Error('Браузер не отвечает 3 минуты'));
    let timer = setTimeout(idle, 180e3);
    const srv = http.createServer(async (req, res) => {
      clearTimeout(timer); timer = setTimeout(idle, 180e3);
      const u = new URL(req.url, 'http://x'), [, kind, i, file] = u.pathname.split('/');
      const send = (type, data) => { res.writeHead(200, { 'Content-Type': type }); res.end(data); };
      if (kind === '') return send('text/html', PAGE);
      if (kind === 'jobs') return send('application/json', JSON.stringify(jobs.map((j, n) => ({ i: n, hero: j.hero }))));
      if (kind === 'glb' && jobs[+i]) { // модель и её внешние текстуры (утилита кладёт png рядом с glb)
        if (!file || file === 'model.glb') return send('model/gltf-binary', readFileSync(jobs[+i].glb));
        const dir = resolve(jobs[+i].glb, '..'), f = resolve(dir, decodeURIComponent(file));
        if (f.startsWith(dir) && existsSync(f)) return send(extname(f) === '.png' ? 'image/png' : 'application/octet-stream', readFileSync(f));
      }
      if (kind === 'three') { const f = resolve(three, '.' + u.pathname.slice(6)); if (f.startsWith(three) && extname(f) === '.js' && existsSync(f)) return send('text/javascript', readFileSync(f)); }
      if (kind === 'done') {
        const c = []; for await (const x of req) c.push(x);
        const png = Buffer.from(Buffer.concat(c).toString().split(',')[1] || '', 'base64'), j = jobs[+i];
        if (png.length) { writeFileSync(j.png, png); console.log(`✓ ${j.group}/${j.name}`); } else console.log(`✗ ${j.group}/${j.name}: ${u.searchParams.get('note')}`);
        left--; return send('text/plain', '');
      }
      if (kind === 'end') { clearTimeout(timer); send('text/plain', ''); srv.close(); ok(); return; }
      res.writeHead(404); res.end();
    }).listen(0, '127.0.0.1', () => {
      const flags = ['--headless=new', '--use-angle=' + (process.platform === 'win32' ? 'd3d11' : 'swiftshader'), '--enable-unsafe-swiftshader', `--user-data-dir=${profile}`, '--no-first-run'];
      if (process.platform === 'linux') flags.push('--no-sandbox');
      child = spawn(chrome, [...flags, `http://127.0.0.1:${srv.address().port}/`], { stdio: 'ignore' });
      child.on('error', fail);
    });
  }).finally(() => { if (child) child.kill(); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} });
  return left;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const list = Object.entries(MODELS).flatMap(([group, m]) => Object.entries(m).map(([name, model]) => ({ group, name, model, hero: group === 'heroes' && name !== 'graves-hand', png: join(OUT, group, name + '.png') })))
    .filter((j) => (!ONLY.length || ONLY.includes(j.group) || ONLY.includes(j.name)) && (FORCE || !existsSync(j.png)));
  const cli = arg('--cli');
  if (cli) {
    const vpk = arg('--vpk') || findVpk();
    if (!vpk || !existsSync(vpk)) { console.error('Не нашёл pak01_dir.vpk. Укажи: --vpk "…\\steamapps\\common\\Deadlock\\game\\citadel\\pak01_dir.vpk"'); process.exit(1); }
    mkdirSync(GLB, { recursive: true });
    for (const j of list) {
      if (findGlb(j.model)) continue;
      const r = spawnSync(cli, ['-i', vpk, '-f', `models/${j.model}.vmdl_c`, '-o', GLB + sep, '-d', '--gltf_export_format', 'glb', '--gltf_export_materials', '--gltf_textures_adapt'], { encoding: 'utf8', maxBuffer: 1 << 26 });
      if (r.error) { console.error(`Не запустилась утилита: ${r.error.message}`); process.exit(1); }
      console.log(findGlb(j.model) ? `выгружено ${j.name}` : `не выгрузилось ${j.name}: ${(r.stderr || r.stdout || '').trim().split('\n').at(-1)}`);
    }
  }
  const jobs = list.map((j) => ({ ...j, glb: findGlb(j.model) })).filter((j) => { if (!j.glb) console.log(`— нет модели ${j.group}/${j.name}`); return j.glb && statSync(j.glb).size; });
  for (const j of jobs) mkdirSync(join(OUT, j.group), { recursive: true });
  if (jobs.length) { const lost = await shoot(jobs); if (lost) console.log(`Не обработано: ${lost}`); }
  console.log(`Готово. Листы: ${OUT}`);
}
