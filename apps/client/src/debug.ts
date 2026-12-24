// Отладочный пульт игры. Выключен по умолчанию; включается адресом `?debug=1` (или localStorage db.debug = 1).
// Зачем: проверять нужное место за секунды (телепорт, выдать вещь, стадия, свой кадр), не пробегая уровень,
// и давать автоматическому игроку (облачный браузер, автотесты) «глаза» в виде текста: состояние мира, ошибки, FPS.
// Две поверхности с одними и теми же командами:
//  • окно в игре (клавиша ` или F8): строка ввода + вывод, читается и человеком, и скриншотом/снимком страницы;
//  • window.__debug — те же команды функциями (для автотестов и будущей админки, docs/admin/README.md).
// Серверные команды (телепорт, вещи, стадия, враги) работают, только если хост запущен с DEBUG_CMDS=1.
// Без ?debug=1 модуль ничего не меняет в игре: только ловит ошибки консоли в кольцевой буфер (это дёшево).
import * as THREE from 'three';
import { fxSet } from './postfx';
import { paintFrame } from './lights';
import { QUALITY } from './quality';
import { PLACES, NPCS, INTERACT, REGIONS, STAGES, ITEMS, WEAPONS, ENEMIES, ROOM_LOCKERS, placeAt, sanitizeLook, validateProfile } from '@db/shared';
import { useHero } from './hero';
import { useUI } from './store';

const qs = new URLSearchParams(location.search);
export const DEBUG = qs.has('debug') ? qs.get('debug') !== '0' : localStorage.getItem('db.debug') === '1';
const w = window as any;

// ---------- ошибки консоли: кольцевой буфер ----------
interface ErrRec { t: number; msg: string; seq: number }
const errs: ErrRec[] = [];
let errSeq = 0;
const pushErr = (msg: string) => { errs.push({ t: Math.round(performance.now() / 1000), msg: msg.slice(0, 400), seq: ++errSeq }); if (errs.length > 60) errs.shift(); };
const origErr = console.error.bind(console);
console.error = (...a: unknown[]) => { pushErr(a.map(x => x instanceof Error ? `${x.message}` : typeof x === 'string' ? x : safe(x)).join(' ')); origErr(...a); };
window.addEventListener('error', e => pushErr(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', e => pushErr(`promise: ${(e.reason as any)?.message ?? e.reason}`));
function safe(x: unknown) { try { return JSON.stringify(x)?.slice(0, 200) ?? String(x); } catch { return String(x); } }

// ---------- FPS: свой счётчик по requestAnimationFrame ----------
const fpsState = { fps: 0, min: 999, frames: 0, t0: performance.now(), worst: 0, last: performance.now(), hist: [] as number[] };
function fpsLoop(now: number) {
  const s = fpsState, dt = now - s.last; s.last = now; s.frames++; if (dt > s.worst) s.worst = dt;
  if (now - s.t0 >= 1000) { s.fps = Math.round(s.frames * 1000 / (now - s.t0)); s.hist.push(s.fps); if (s.hist.length > 30) s.hist.shift(); s.min = Math.min(...s.hist); s.frames = 0; s.t0 = now; s.worst = 0; }
  requestAnimationFrame(fpsLoop);
}
requestAnimationFrame(fpsLoop);

// ---------- быстрый вход: ?bot=Имя — житель по умолчанию и сразу в игру ----------
if (DEBUG && qs.get('bot')) {
  const name = qs.get('bot')!.slice(0, 20), f = qs.get('sex') === 'f';
  if (!localStorage.getItem('db.hero.v1') || qs.has('fresh')) localStorage.setItem('db.hero.v1', JSON.stringify({ v: 2, made: true, name,
    look: { sex: f ? 'f' : 'm', hair: f ? 'Hair_Long' : 'Hair_SimpleParted', hairColor: f ? '#8e2c1f' : '#3b2416', trim: f ? '#58d4ff' : '#e8b83a', num: '67' },
    profile: { stats: { СИЛ: 6, ВОС: 6, ВЫН: 5, ИНТ: 6, ХАР: 5, ЛОВ: 6, УДЧ: 6 }, tags: ['Лёгкое оружие', 'Взлом', 'Наука'], bg: 2 },
    heroId: 'h-debug-' + name.toLowerCase().replace(/[^a-zа-я0-9]/gi, '') }));
  // hero.ts уже прочитал хранилище (его тянут импорты выше) — перечитываем, иначе открывается редактор
  const h = JSON.parse(localStorage.getItem('db.hero.v1')!); useHero.setState({ name: h.name, look: sanitizeLook(h.look), profile: validateProfile(h.profile) ?? useHero.getState().profile, heroId: h.heroId, saved: true, made: !!h.made });
  useUI.setState({ screen: 'lobby' });   // и первый экран store.ts выбрал тогда же, по пустому хранилищу
  localStorage.setItem('db.prologue.' + 'h-debug-' + name.toLowerCase().replace(/[^a-zа-я0-9]/gi, ''), '1');
  if (qs.get('view')) localStorage.setItem('db.view', qs.get('view')!);
  sessionStorage.setItem('db.enter', '1');   // Lobby сам войдёт в игру (как после обновления страницы)
}
if (DEBUG) w.__forceInput = true;   // в облачном браузере нет захвата мыши: клавиши идут в игру и без него

// ---------- поиск мест ----------
export interface Spot { kind: string; id: string; name: string; x: number; z: number }
function allSpots(): Spot[] {
  const out: Spot[] = [];
  for (const p of PLACES) out.push({ kind: 'место', id: p.id, name: p.name, x: p.x, z: p.z });
  for (const n of NPCS) out.push({ kind: 'житель', id: n.id, name: n.name, x: n.x, z: n.z });
  for (const i of INTERACT as any[]) if (Number.isFinite(i.x)) out.push({ kind: 'предмет', id: i.id, name: i.name ?? i.id, x: i.x, z: i.z });
  for (const r of REGIONS) out.push({ kind: 'комната', id: r.id, name: r.id, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
  for (const l of ROOM_LOCKERS) out.push({ kind: 'шкафчик', id: l.id, name: l.name, x: l.x, z: l.z });
  return out;
}
const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[«»"]/g, '');
export function findSpots(q: string): Spot[] {
  const n = norm(q), all = allSpots();
  const exact = all.filter(s => norm(s.id) === n || norm(s.name) === n);
  return exact.length ? exact : all.filter(s => norm(s.id).includes(n) || norm(s.name).includes(n));
}

// ---------- доступ к игре ----------
const net = () => w.__net;
const room = () => net()?.room;
const dbg = (m: Record<string, unknown>) => { const r = room(); if (!r) throw new Error('нет связи с сервером: сначала войдите в игру'); r.send('dbg', m); };
const me = () => net()?.me;
const keys = () => w.__keys;
let serverReply: any = null, replyHooked: any = null;
function hookReplies() { const r = room(); if (!r || replyHooked === r) return; replyHooked = r; r.onMessage('dbg', (m: any) => { serverReply = m; print(fmt(m)); }); }
setInterval(hookReplies, 500);

const r1 = (v: number) => Math.round(v * 10) / 10;
function fmt(x: unknown): string { return typeof x === 'string' ? x : JSON.stringify(x, null, 1); }

/** Сжатое состояние: игрок, задание, враги рядом, машины, сеть, FPS, ошибки */
export function state() {
  const n = net(); if (!n) return { screen: (document.querySelector('.join') ? 'лобби' : 'загрузка'), fps: fpsState.fps, errors: errs.length };
  const m = n.me, v = n.vitals, pl = placeAt(m.x, m.z), st = STAGES[n.quest.stage];
  const enemies = [...n.enemies.values()].filter((e: any) => e.view.state !== 3).map((e: any) => ({ type: e.type, d: r1(Math.hypot(e.view.x - m.x, e.view.z - m.z)), hp: r1(e.view.hp) }))
    .sort((a: any, b: any) => a.d - b.d).slice(0, 8);
  const near = allSpots().map(s => ({ ...s, d: Math.hypot(s.x - m.x, s.z - m.z) })).filter(s => s.d < 12 && s.kind !== 'комната').sort((a, b) => a.d - b.d).slice(0, 6).map(s => `${s.kind} ${s.name} (${r1(s.d)} м)`);
  return {
    pos: [r1(m.x), r1(m.y), r1(m.z)], yaw: r1(keys()?.look?.yaw ?? 0), place: pl?.name ?? '—', stage: st ? `${n.quest.stage} ${st.id} «${st.title}»` : n.quest.stage,
    goal: st?.goal, hp: r1(v.hp), state: v.state, weapon: v.weapon || '—', ammo: v.ammo, armed: v.armed, rads: Math.round(v.rads),
    inv: Object.entries(n.inv.items).filter(([, c]) => (c as number) > 0).slice(0, 20).map(([k, c]) => `${k}×${c}`).join(' '),
    squad: [...n.remotes.values()].map((r: any) => `${n.roster.get(r.id)?.name ?? r.id} (${r1(Math.hypot(r.view.x - m.x, r.view.z - m.z))} м)`),
    enemies, near, cars: [...n.cars.values()].map((c: any) => `${c.type} ${r1(Math.hypot(c.view.x - m.x, c.view.z - m.z))} м`),
    dialog: n.dlg?.node ? `${n.dlg.speaker}` : null, time: (() => { const t = Math.floor(n.worldTimeNow()); return `день ${n.clock.day}, ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; })(),
    net: { rtt: Math.round(n.stats.rtt), snaps: n.stats.snapsPerSec, corr: n.stats.corr }, fps: fps(), errors: errs.length,
  };
}
/** calls/tris — проход основной камеры по сцене (как до постобработки); frameCalls/frameTris/passes — весь кадр.
 *  Стенд считает их сам (countFrames в stand.ts); без стенда — gl.info, то есть последний gl.render. */
export function fps() {
  const gl = w.__gl, info = gl?.info?.render, f = w.__frameInfo, base = { now: fpsState.fps, min30s: fpsState.min === 999 ? 0 : fpsState.min, gpu: gpuName(), /** плотность пикселей (AutoRes), пресет и сколько ламп реально светит */ dpr: gl?.getPixelRatio?.(), q: QUALITY, lamps: w.__lamps };
  return f ? { ...base, calls: f.sCalls || info?.calls, tris: f.sTris || info?.triangles, frameCalls: f.calls, frameTris: f.tris, passes: f.passes, postfx: f.postfx }
    : { ...base, calls: info?.calls, tris: info?.triangles };
}
let gpu = '';
function gpuName() { if (gpu) return gpu; const g = w.__gl?.getContext?.(); if (!g) return ''; const ext = g.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); return gpu; }
export const errors = (n = 15) => errs.slice(-n).map(e => `[${e.t}с] ${e.msg}`);
/** Ошибки новее отметки seq (для стенда): [список, новая отметка] */
export const errorsSince = (seq: number): [string[], number] => [errs.filter(e => e.seq > seq).map(e => `[${e.t}с] ${e.msg}`), errSeq];

/** Свой кадр: перерисовать и забрать холст как JPEG (data URL). Для админки и автотестов. */
export function frame(quality = 0.8): string {
  const gl = w.__gl, sc = w.__scene, cam = w.__cam; if (!gl || !sc || !cam) throw new Error('сцены нет: войдите в игру');
  paintFrame(gl, sc, cam); return gl.domElement.toDataURL('image/jpeg', quality);
}

// ---------- ходьба и взгляд (для игрока без мыши) ----------
let walking: ReturnType<typeof setInterval> | null = null;
function stopWalk() { if (walking) clearInterval(walking); walking = null; const k = keys(); for (const c of ['KeyW', 'ShiftLeft', 'KeyA', 'KeyD']) k?.release(c); }
/** Идти к точке через дверные проёмы (pathStep), бегом; упёрся — обходит боком. Как боты E2E. */
export function walk(x: number, z: number, ms = 60000) {
  stopWalk(); const k = keys(), nav = w.__nav, t0 = Date.now(); let lx = me().x, lz = me().z, still = 0, side = 1, dodge = 0;
  k.press('ShiftLeft');
  walking = setInterval(() => {
    const m = me(); if (Math.hypot(x - m.x, z - m.z) < 0.6) { stopWalk(); print(`дошёл: ${r1(m.x)}, ${r1(m.z)}`); return; }
    const [tx, tz] = nav ? nav(m.x, m.z, x, z) : [x, z];
    k.look.yaw = Math.atan2(-(tx - m.x), -(tz - m.z)); k.press('KeyW');
    still = Math.hypot(m.x - lx, m.z - lz) < 0.03 ? still + 1 : 0; lx = m.x; lz = m.z;
    if (still > 12) { side = -side; dodge = 22; still = 0; }
    k[dodge > 0 && side > 0 ? 'press' : 'release']('KeyD'); k[dodge > 0 && side < 0 ? 'press' : 'release']('KeyA'); if (dodge > 0) dodge--;
    if (Date.now() - t0 > ms) { stopWalk(); print(`не дошёл: стою в ${r1(m.x)}, ${r1(m.z)}`); }
  }, 40);
  return `иду к ${x}, ${z}`;
}

// ---------- свободная камера ----------
// ---------- проверка столкновений: идти напролом сквозь то, что нарисовано ----------
const nap = (ms: number) => new Promise(r => setTimeout(r, ms));
const shownMesh = (o: any) => { if (!o.isMesh) return false; const mt = Array.isArray(o.material) ? o.material[0] : o.material; if (mt && (mt.visible === false || mt.colorWrite === false || (mt.transparent && mt.opacity < 0.1))) return false; for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };
/** Встать в (x, z) и идти по прямой к (tx, tz) без обхода: луч на высоте пояса находит первую нарисованную стенку,
 *  бот жмёт W и смотрит, прошёл ли сквозь неё. Строка-итог: ПРОШЁЛ НАСКВОЗЬ / упёрся / не дошёл. */
export async function probe(x: number, z: number, tx: number, tz: number): Promise<string> {
  stopWalk(); dbg({ at: [x, z, 0] });
  for (const t0 = performance.now(); performance.now() - t0 < 6000;) { await nap(200); const m = me(); if (m && Math.hypot(m.x - x, m.z - z) < 1.5) break; }
  await nap(1500);   // мир вокруг догрузился, сервер поставил на землю
  const m = me(), sx = m.x, sz = m.z, dx = tx - sx, dz = tz - sz, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, yaw = Math.atan2(-ux, -uz);
  const rc = new THREE.Raycaster(new THREE.Vector3(sx + ux * 0.6, (m.y ?? 0) + 1, sz + uz * 0.6), new THREE.Vector3(ux, 0, uz), 0, L);
  rc.camera = w.__cam;   // спрайтам (таблички, частицы) без камеры луч не считается
  const meshes: any[] = []; w.__scene.traverse((o: any) => { if (shownMesh(o) && !o.isSprite) meshes.push(o); });
  const hits: THREE.Intersection[] = []; for (const o of meshes) { try { rc.intersectObject(o, false, hits); } catch { /* сломанная сетка не валит проверку */ } }
  const hit = hits.sort((a, b) => a.distance - b.distance)[0];
  if (!hit) return `(${r1(sx)}, ${r1(sz)}) → (${tx}, ${tz}): на высоте пояса ничего не нарисовано`;
  const wall = hit.distance + 0.6, what = `${hit.object.name || hit.object.type} в ${r1(hit.point.x)}, ${r1(hit.point.z)}`;
  const k = keys(); k.look.yaw = yaw; k.press('KeyW');
  let best = 0, gain = performance.now();
  for (const t0 = performance.now(); performance.now() - t0 < Math.max(5000, wall * 700);) {
    await nap(100); k.look.yaw = yaw; const p = me(), along = (p.x - sx) * ux + (p.z - sz) * uz;
    if (along > best + 0.05) { best = along; gain = performance.now(); }
    if (along > wall + 0.8 || performance.now() - gain > 1200) break;
  }
  k.release('KeyW');
  return best > wall + 0.8 ? `ПРОШЁЛ НАСКВОЗЬ: стенка в ${r1(wall)} м (${what}), прошёл ${r1(best)} м`
    : best > wall - 1.5 ? `упёрся: стенка в ${r1(wall)} м (${what}), дошёл до ${r1(best)} м — столкновение есть`
    : `не дошёл до стенки: встал на ${r1(best)} м, стенка в ${r1(wall)} м (${what}) — держит что-то другое`;
}
export function cam(a: number[] | null) { w.__free = a && a.length >= 6 ? a : null; return a ? 'камера закреплена' : 'камера снова за игроком'; }

// ---------- команды ----------
type Cmd = { args: string; help: string; run: (a: string[]) => unknown };
const num = (s: string | undefined, d = 0) => { const v = Number(s); return Number.isFinite(v) ? v : d; };
export const COMMANDS: Record<string, Cmd> = {
  help: { args: '', help: 'список команд', run: () => Object.entries(COMMANDS).map(([k, c]) => `${k} ${c.args}`.padEnd(30) + c.help).join('\n') },
  state: { args: '', help: 'где я, задание, здоровье, враги и места рядом, FPS', run: () => state() },
  fps: { args: '', help: 'FPS, вызовы отрисовки, видеокарта', run: () => fps() },
  errors: { args: '[n]', help: 'последние ошибки консоли', run: a => errors(num(a[0], 15)).join('\n') || 'ошибок нет' },
  places: { args: '[фильтр]', help: 'места, жители, предметы, комнаты с координатами', run: a => (a.length ? findSpots(a.join(' ')) : allSpots().filter(s => s.kind === 'место'))
    .slice(0, 40).map(s => `${s.kind.padEnd(8)} ${s.id.padEnd(16)} ${s.name} [${r1(s.x)}, ${r1(s.z)}]`).join('\n') || 'ничего не нашёл' },
  tp: { args: '<место|житель|x z> [dy]', help: 'телепорт (сервер: DEBUG_CMDS=1)', run: a => {
    if (a.length >= 2 && Number.isFinite(+a[0]) && Number.isFinite(+a[1])) { dbg({ at: [+a[0], +a[1], num(a[2])] }); return `телепорт: ${a[0]}, ${a[1]}`; }
    const f = findSpots(a.join(' ')); if (!f.length) return 'не нашёл такого места (places <фильтр>)';
    const s = f[0], dx = s.kind === 'житель' ? 1.5 : 0; dbg({ at: [s.x + dx, s.z] }); return `телепорт: ${s.kind} ${s.name} [${r1(s.x)}, ${r1(s.z)}]` + (f.length > 1 ? `\nещё совпадения: ${f.slice(1, 6).map(x => x.id).join(', ')}` : ''); } },
  give: { args: '<вещь> [n] …', help: 'выдать вещи: give smg 1 ammo10 60', run: a => { const g: Record<string, number> = {};
    for (let i = 0; i < a.length; i++) { const id = a[i], n = Number.isFinite(+a[i + 1]) ? +a[++i] : 1; g[id] = n; }
    const bad = Object.keys(g).filter(k => !ITEMS[k] && !WEAPONS[k]); dbg({ give: g }); return `выдано: ${safe(g)}` + (bad.length ? `\nнеизвестные id: ${bad.join(', ')} (items <фильтр>)` : ''); } },
  wield: { args: '<ствол>', help: 'взять ствол в руки: wield smg (KeyX — убрать)', run: a => { if (!WEAPONS[a[0]]) return 'стволы: ' + Object.keys(WEAPONS).join(', '); net().weapon(a[0]); return `в руках ${a[0]}`; } },
  items: { args: '[фильтр]', help: 'id вещей и стволов', run: a => [...Object.keys(WEAPONS).map(k => `ствол ${k}`), ...Object.entries(ITEMS).map(([k, d]: any) => `вещь  ${k} ${d.name ?? ''}`)]
    .filter(s => !a[0] || norm(s).includes(norm(a[0]))).slice(0, 60).join('\n') },
  stage: { args: '<n|id>', help: 'перейти к стадии сюжета', run: a => { const i = Number.isFinite(+a[0]) ? +a[0] : STAGES.findIndex(s => s.id === a[0]);
    if (i < 0 || !STAGES[i]) return 'стадии: ' + STAGES.map((s, k) => `${k} ${s.id}`).join(', '); dbg({ stage: i }); return `стадия ${i} ${STAGES[i].id} «${STAGES[i].title}»`; } },
  stages: { args: '', help: 'все стадии сюжета', run: () => STAGES.map((s, k) => `${k} ${s.id.padEnd(10)} ${s.title}`).join('\n') },
  level: { args: '<n>', help: 'поставить уровень жителя', run: a => { dbg({ level: num(a[0], 1) }); return `уровень ${num(a[0], 1)}`; } },
  hp: { args: '<0..1>', help: 'здоровье долей', run: a => { dbg({ hp: num(a[0], 1) }); return 'ок'; } },
  down: { args: '', help: 'упасть (проверить ревайв)', run: () => { dbg({ down: true }); return 'ок'; } },
  kill: { args: '', help: 'убить всех врагов', run: () => { dbg({ kill: true }); return 'ок'; } },
  spawn: { args: '<враг> [дист]', help: 'враг перед лицом', run: a => { if (!ENEMIES[a[0]]) return 'враги: ' + Object.keys(ENEMIES).join(', ');
    const m = me(), y = keys().look.yaw, d = num(a[1], 8); dbg({ spawn: [a[0], m.x - Math.sin(y) * d, m.z - Math.cos(y) * d], yaw: y }); return `${a[0]} в ${d} м`; } },
  time: { args: '<час> [день]', help: 'время суток', run: a => { dbg({ time: Math.round(num(a[0], 12) * 60), ...(a[1] ? { day: num(a[1]) } : {}) }); return 'ок'; } },   // часы мира — в минутах
  flag: { args: '<флаг…>', help: 'поставить флаги задания', run: a => { dbg({ flags: a }); return 'ок'; } },
  dump: { args: '', help: 'правда сервера: игроки, враги, стадия, флаги', run: () => { serverReply = null; dbg({ dump: true }); return 'запросил у сервера…'; } },
  walk: { args: '<x z | место>', help: 'идти туда своими ногами', run: a => { if (Number.isFinite(+a[0])) return walk(+a[0], +a[1]); const f = findSpots(a.join(' '))[0]; return f ? walk(f.x, f.z) : 'не нашёл'; } },
  stop: { args: '', help: 'остановиться', run: () => { stopWalk(); return 'стою'; } },
  face: { args: '[враг]', help: 'навести прицел (центр экрана) на ближайшего живого врага', run: a => { const m = me(), n = net();
    const es = [...n.enemies.values()].filter((e: any) => e.view.state !== 3 && (!a[0] || e.type === a[0])).sort((p: any, q: any) => Math.hypot(p.view.x - m.x, p.view.z - m.z) - Math.hypot(q.view.x - m.x, q.view.z - m.z));
    const e: any = es[0]; if (!e) return 'врагов нет'; void aimAt(e); return `навожу на ${e.type}, ${r1(Math.hypot(e.view.x - m.x, e.view.z - m.z))} м`; } },
  probe: { args: '<x z tx tz>', help: 'идти напролом из (x z) к (tx tz): проходит ли сквозь нарисованную стенку', run: a => { void probe(num(a[0]), num(a[1]), num(a[2]), num(a[3])).then(r => print(r)); return 'иду напролом…'; } },
  aimed: { args: '', help: 'как навёлся прицел после face', run: () => lastAim },
  look: { args: '<рысканье°> [тангаж°]', help: 'повернуть взгляд (0 = на север, −z)', run: a => { const l = keys().look; l.yaw = num(a[0]) * Math.PI / 180; if (a[1]) l.pitch = num(a[1]) * Math.PI / 180; return 'ок'; } },
  turn: { args: '<°>', help: 'повернуться на угол (+ влево)', run: a => { keys().look.yaw += num(a[0]) * Math.PI / 180; return 'ок'; } },
  key: { args: '<код> [мс]', help: 'нажать клавишу: key KeyE 600', run: a => { const k = keys(), c = a[0], ms = num(a[1], 120); k.press(c); setTimeout(() => k.release(c), ms); return `${c} ${ms} мс`; } },
  fire: { args: '[мс]', help: 'стрелять', run: a => { const m = keys().mouse; m.fire = true; m.clicks++; setTimeout(() => { m.fire = false; }, num(a[0], 150)); return 'бах'; } },
  aim: { args: '[on|off]', help: 'прицел', run: a => { keys().mouse.aim = a[0] !== 'off'; return 'ок'; } },
  cam: { args: '<x y z lx ly lz | off>', help: 'свободная камера', run: a => cam(a[0] === 'off' || !a.length ? null : a.map(Number)) },
  view: { args: '<fp|tp>', help: 'вид от первого/третьего лица (после перезагрузки)', run: a => { localStorage.setItem('db.view', a[0] || 'tp'); return 'перезагрузите страницу'; } },
  fx: { args: '[on|off|all|bare|reset|-ao|-bloom|-smaa|+…]', help: 'постобработка: включить, выключить, убрать часть (замер цены)', run: a => fxSet(a) },
  dpr: { args: '<n|auto>', help: 'закрепить плотность пикселей (замер FPS без автоподстройки)', run: a => { w.__dprPin = a[0] && a[0] !== 'auto' ? num(a[0], 1) : null; return w.__dprPin ? `плотность ${w.__dprPin}` : 'плотность — автоматически'; } },
  hide: { args: '', help: 'спрятать пульт (` или F8 — показать)', run: () => { toggle(false); return ''; } },
  clear: { args: '', help: 'очистить вывод', run: () => { out.textContent = ''; return ''; } },
};
// ---------- наведение: луч из камеры через цель (камера из-за плеча — от героя считать нельзя) ----------
let lastAim = 'face ещё не вызывали';
const frame2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
async function aimAt(e: any) {
  const l = keys().look; let sy = 1, sp = 1, py = Infinity, pp = Infinity, err = 0;
  lastAim = `навожу на ${e.type}…`;
  for (let i = 0; i < 25; i++) {
    const cam = w.__cam; if (!cam) { lastAim = 'камеры нет'; return; }
    cam.updateMatrixWorld(); const m = cam.matrixWorld.elements;
    const fx = -m[8], fy = -m[9], fz = -m[10];                       // куда смотрит центр экрана
    const tx = e.view.x - m[12], ty = (e.view.y ?? 0) + 1.2 - m[13], tz = e.view.z - m[14], d = Math.hypot(tx, ty, tz) || 1;   // в грудь
    let dy = Math.atan2(-tx, -tz) - Math.atan2(-fx, -fz); dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dp = Math.asin(Math.max(-1, Math.min(1, ty / d))) - Math.asin(Math.max(-1, Math.min(1, fy)));
    err = Math.hypot(dy, dp); lastAim = `прицел на ${e.type}: промах ${r1(err * 180 / Math.PI)}°`; if (err < 0.004) break;
    // знаки у камеры заранее не известны: ошибка по оси выросла — разворачиваем поправку
    if (Math.abs(dy) > 0.004 && Math.abs(dy) > py * 1.05) sy = -sy; if (Math.abs(dp) > 0.004 && Math.abs(dp) > pp * 1.05) sp = -sp;
    py = Math.abs(dy); pp = Math.abs(dp); l.yaw += sy * dy; l.pitch = (l.pitch ?? 0) + sp * dp; await frame2();
  }
  lastAim = `прицел на ${e.type}: промах ${r1(err * 180 / Math.PI)}°`; print(lastAim);
}

export function exec(line: string): string {
  const [c, ...a] = line.trim().split(/\s+/); if (!c) return '';
  const cmd = COMMANDS[c]; if (!cmd) return `нет команды «${c}». help — список`;
  try { const r = cmd.run(a); return r === undefined ? 'ок' : fmt(r); } catch (e: any) { return `ошибка: ${e?.message ?? e}`; }
}

// ---------- окно пульта ----------
let box: HTMLDivElement, out: HTMLPreElement, bar: HTMLDivElement, input: HTMLInputElement, shown = true;
function print(s: string) { if (!out || !s) return; out.textContent = (s + '\n' + out.textContent).slice(0, 12000); }
function toggle(on = !shown) { shown = on; if (box) box.style.display = on ? 'flex' : 'none'; if (on) input?.focus(); else input?.blur(); }
function mount() {
  box = document.createElement('div'); box.id = 'dbg';
  box.style.cssText = 'position:fixed;top:8px;right:8px;width:460px;max-height:62vh;display:flex;flex-direction:column;z-index:99999;font:12px/1.35 Iosevka,monospace;color:#d8f5c8;background:rgba(10,14,10,.86);border:1px solid #6a8a4a;pointer-events:auto';
  bar = document.createElement('div'); bar.id = 'dbg-bar'; bar.style.cssText = 'padding:3px 6px;background:#2a3a1e;color:#f0e6a0;white-space:pre';
  input = document.createElement('input'); input.id = 'dbg-in'; input.placeholder = 'команда (help) — Enter'; input.setAttribute('aria-label', 'отладочная команда');
  input.style.cssText = 'margin:4px;padding:3px 5px;background:#0d140b;color:#e8ffd8;border:1px solid #4a6a3a;font:inherit';
  out = document.createElement('pre'); out.id = 'dbg-out'; out.style.cssText = 'margin:0;padding:4px 6px;overflow:auto;white-space:pre-wrap;flex:1';
  const hist: string[] = []; let hi = 0;
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { const line = input.value; input.value = ''; if (line) { hist.push(line); hi = hist.length; } const r = exec(line); print(`> ${line}${r ? '\n' + r : ''}`); }
    else if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); input.value = hist[hi] ?? ''; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); input.value = hist[hi] ?? ''; e.preventDefault(); }
    else if (e.key === 'Escape' || e.key === '`' || e.key === 'F8') { input.blur(); e.preventDefault(); }
  });
  input.addEventListener('keyup', e => e.stopPropagation());
  box.append(bar, input, out); document.body.append(box);
  window.addEventListener('keydown', e => { if ((e.code === 'Backquote' || e.code === 'F8') && (e.target as HTMLElement)?.tagName !== 'INPUT') { e.preventDefault(); if (shown && document.activeElement !== input) input.focus(); else toggle(); } });
  setInterval(() => {
    const n = net(), m = n?.me, pl = m ? placeAt(m.x, m.z) : null, st = n ? STAGES[n.quest.stage] : null;
    bar.textContent = `FPS ${fpsState.fps} (мин ${fpsState.min === 999 ? '—' : fpsState.min}) · ошибок ${errs.length}` + (m ? ` · ${r1(m.x)}, ${r1(m.z)} · ${pl?.name ?? '—'} · ${st?.id ?? ''} · ХП ${r1(n.vitals.hp)}` : '');
  }, 500);
  print('Отладочный пульт: help — команды; ` или F8 — фокус/скрыть. Серверные команды — если хост с DEBUG_CMDS=1.');
  // ?cmd=tp hills;give smg 1 — выполнить после входа в игру (когда сцена готова)
  const auto = qs.get('cmd'); if (auto) { const iv = setInterval(() => { if (!room() || !w.__ready) return; clearInterval(iv); auto.split(';').forEach(l => print(`> ${l}\n${exec(l)}`)); }, 500); }
}
if (DEBUG && qs.has('stand')) void import('./stand').then(m => m.startStand());   // испытательный стенд: сценарии stand/scenarios.json
if (DEBUG) { w.__debug = { exec, state, fps, errors, frame, findSpots, walk, cam, COMMANDS }; if (document.body) mount(); else addEventListener('DOMContentLoaded', mount); }
else w.__debug = { state, fps, errors, frame };
