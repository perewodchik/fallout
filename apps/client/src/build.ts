// Режим строительства: что выбрано, куда смотрит игрок, можно ли поставить. Решает сервер (Base.ts), здесь — тот же расчёт
// из packages/shared/src/building.ts, чтобы призрак сразу был зелёным, жёлтым или красным.
import * as THREE from 'three';
import { BASE, BLUEPRINTS, BUILD_CATS, BUILT, CELL, LEVEL, MAT_IDS, PAINTS, PIECES, PS, SLAB, WORLD, cellAt, cellCenter, checkPlace, checkPlan, expandPlan, inZone, levelAt, levelY, pieceHp, rayBox,
  rayTerrain, type BuildCat, type Mat, type NewPiece, type Piece, type Place } from '@db/shared';
import { net } from './net';
import { look } from './input';
import { sfx } from './sfx';
import { chosen, source } from './target';

export interface Entry { id: string; name: string; plan?: boolean }
export const entries = (cat: BuildCat): Entry[] => cat === 'plan' ? Object.entries(BLUEPRINTS).map(([id, b]) => ({ id, name: b.name, plan: true })) : Object.values(PIECES).filter(p => p.cat === cat);
export const build = {
  on: false, cat: 'frame' as BuildCat, idx: { frame: 0, fence: 0, furn: 0, power: 0, plan: 0 } as Record<BuildCat, number>, mat: 'metal' as Mat, turn: 0,
  ghost: [] as NewPiece[], place: { ok: false, why: '' } as Place, /** деталь под прицелом — снести или починить */ aim: null as Piece | null, rev: 0, /** краска в руках */ paint: 1,
  /** камера планировщика: курсор на земле и взгляд, с которым в неё вошли */ top: false, cur: { x: 0, z: 0 }, yaw: 0, pitch: 0,
  get entry(): Entry { const l = entries(this.cat); return l[this.idx[this.cat] % l.length]; },
};
/** Строить можно в зоне базы и рядом с ней */
export const canBuild = () => net.vitals.state === PS.Ok && !net.quest.done && levelAt(net.me.x) === 4 && inZone(net.me.x, net.me.z, 5) && !net.seatOf(net.id);
export function toggleBuild(on = !build.on) { if (on && !canBuild()) return false; if (build.on === on) return false; if (!on) topView(false); build.on = on; build.ghost = []; build.aim = null; sfx(on ? 'open' : 'close'); return true; }

/** Камера планировщика: вид сверху, мышь водит курсор, а не взгляд. Дальше вытянутой руки строить нельзя и отсюда */
export function topView(on: boolean) {
  if (build.top === on) return; build.top = on;
  if (on) { build.yaw = look.yaw; build.pitch = look.pitch; build.cur = { x: net.me.x - Math.sin(look.yaw) * 3, z: net.me.z - Math.cos(look.yaw) * 3 }; } else look.pitch = build.pitch;
  sfx('tick');
}
const TOP_REACH = 10;
/** Поставить камеру над игроком. true — вид сверху включён */
export function topCamera(cam: THREE.Camera): boolean {
  if (!build.on || !build.top) return false;
  // движение мыши, накопленное во взгляде, превращаем в сдвиг курсора
  const k = 0.012 / look.sens, r = (build.yaw - look.yaw) * k, f = (look.pitch - build.pitch) * k, s = Math.sin(build.yaw), c = Math.cos(build.yaw); look.yaw = build.yaw; look.pitch = build.pitch = -0.2;
  build.cur.x += r * c - f * s; build.cur.z += -r * s - f * c;
  const dx = build.cur.x - net.me.x, dz = build.cur.z - net.me.z, l = Math.hypot(dx, dz); if (l > TOP_REACH) { build.cur.x = net.me.x + dx / l * TOP_REACH; build.cur.z = net.me.z + dz / l * TOP_REACH; }
  cam.position.set(net.me.x, net.me.y + 19, net.me.z); cam.rotation.set(-Math.PI / 2 + 0.001, build.yaw, 0, 'YXZ'); return true;
}
/** Чем красить деталь под прицелом: той же краской, а уже такая — следующей */
export const nextPaint = (a: Piece) => (a.c ?? 0) === build.paint ? (build.paint + 1) % PAINTS.length : build.paint;
const quarter = () => Math.round(look.yaw / (Math.PI / 2)), snap = (v: number) => Math.round(v * 4) / 4;
const o = new THREE.Vector3(), d = new THREE.Vector3(), p = new THREE.Vector3();
/** Луч взгляда: первая преграда (земля, стена, плита) не дальше 8 м от игрока */
function aimAt(cam: THREE.Camera) {
  if (build.top) { o.set(build.cur.x, net.me.y + 14, build.cur.z); d.set(0, -1, 0); return cast(40); }
  cam.getWorldDirection(d); o.copy(cam.position); const eye = net.me.y + 1.5, skip = Math.max(0, (net.me.x - o.x) * d.x + (eye - o.y) * d.y + (net.me.z - o.z) * d.z) + 0.3; o.addScaledVector(d, skip); return cast(8);
}
function cast(max: number) {
  let far = max, box: { pid?: number } | null = null; const org = { x: o.x, y: o.y, z: o.z }, dir = { x: d.x, y: d.y, z: d.z };
  if (d.y < 0) { const t = rayTerrain(o, d, far); if (t < far) far = t; }
  for (const b of WORLD.boxes) { if (Math.abs(b.x - o.x) > b.w / 2 + 8 || Math.abs(b.z - o.z) > b.d / 2 + 8 || b.kind === 'bound') continue; const t = rayBox(org, dir, b); if (t < far) { far = t; box = b; } }
  return { far, box };
}
const blank = (): NewPiece => ({ t: '', m: build.mat, gx: 0, gz: 0, lv: 0, dir: 0, x: 0, z: 0, rot: 0 });
const lvOf = (y: number) => Math.max(0, Math.floor((y - SLAB + 0.1) / LEVEL));
let memo = '';
/** Каждый кадр: куда встанет выбранная деталь */
export function updateBuild(cam: THREE.Camera) {
  if (!build.on) return; if (!canBuild()) { toggleBuild(false); return; }
  const { far, box } = aimAt(cam), e = build.entry, have = [net.base.stock, net.inv.items], g = BUILT.grid; p.copy(o).addScaledVector(d, far);
  build.aim = box?.pid !== undefined ? net.base.pieces.get(box.pid) ?? null : null;
  const key = [e.id, build.mat, build.turn, quarter(), p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), net.base.version, net.questVersion].join(); if (key === memo) return; memo = key; build.rev++;
  const [gx, gz] = cellAt(p.x, p.z), set = (l: NewPiece[], r: Place) => { build.ghost = l; build.place = r; };
  if (e.plan) { const l = expandPlan(e.id, gx, gz, ((build.turn - quarter()) % 4 + 8) % 4, build.mat); set(l, checkPlan(l, g, have)); return; }
  const def = PIECES[e.id], q = { ...blank(), t: e.id, gx, gz, lv: lvOf(p.y) }, test = (n: NewPiece) => checkPlace(n, g, have);
  if (def.id === 'floor' || def.id === 'roof') {   // перекрытие: луч проходит плоскость этажа — первая подходящая клетка на его пути
    for (let t = 0.2; t < (build.top ? far + 1.5 : Math.min(8, far + 1.5)); t += 0.2) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, lv = Math.round((y - SLAB) / LEVEL); if (lv < 1 || Math.abs(y - levelY(lv)) > 0.6) continue; const [a, b] = cellAt(x, z), n = { ...q, gx: a, gz: b, lv }, r = test(n); if (r.ok) { set([n], r); return; } }
    q.lv = Math.max(1, lvOf(p.y - 0.4) + 1); const n = q.lv > 3 ? { ...q, lv: 3 } : q; set([n], test(n)); return;
  }
  if (def.kind === 'cell') { if (def.id === 'foundation') q.lv = 0; q.rot = (quarter() + build.turn) * Math.PI / 2; set([q], test(q)); return; }
  if (def.kind === 'edge') {
    const fx = (p.x - BASE.x0) / CELL - gx, fz = (p.z - BASE.z0) / CELL - gz, near = [[fz, gx, gz, 0], [1 - fz, gx, gz + 1, 0], [fx, gx, gz, 1], [1 - fx, gx + 1, gz, 1]].sort((a, b) => a[0] - b[0])[0];
    const n = { ...q, gx: near[1], gz: near[2], dir: near[3] }; if (g.edge(n.gx, n.gz, n.dir, n.lv) && p.y > levelY(n.lv) + 1.3) n.lv++; set([n], test(n)); return;
  }
  if (def.kind === 'sign') {   // вывеска — на стену под прицелом, с той стороны, где стоит игрок
    const w = build.aim && PIECES[build.aim.t].kind === 'edge' ? build.aim : null; if (!w) { set([], { ok: false, why: 'Наведите на стену' }); return; }
    const [cx, cz] = cellCenter(w.gx, w.gz), side = w.dir === 0 ? Math.sign(net.me.z - (cz - 1)) || 1 : Math.sign(net.me.x - (cx - 1)) || 1;
    const n = { ...q, lv: w.lv, x: w.dir === 0 ? cx : cx - 1 + side * 0.13, z: w.dir === 0 ? cz - 1 + side * 0.13 : cz, rot: w.dir === 0 ? side > 0 ? 0 : Math.PI : side * Math.PI / 2 }; set([n], test(n)); return;
  }
  // мебель: упёрлась в стену — отодвигается к игроку, пока не встанет
  q.rot = quarter() * Math.PI / 2 + build.turn * Math.PI / 12; let first: [NewPiece, Place] | null = null;
  for (let k = 0; k < 8; k++) { const n = { ...q, x: snap(p.x - d.x * k * 0.25), z: snap(p.z - d.z * k * 0.25) }, r = test(n); first ??= [n, r]; if (r.ok) { set([n], r); return; } if (!/Мешает|стен|Вне/.test(r.why)) break; }
  set([first![0]], first![1]);
}
/** ЛКМ — поставить */
export function placeNow() {
  if (!build.ghost.length || !build.place.ok) { sfx('deny'); net.onNote?.(build.place.why || 'Сюда не поставить'); return; }
  if (build.entry.plan) { const [gx, gz] = cellAt(p.x, p.z); net.build({ do: 'plan', id: build.entry.id, gx, gz, r: ((build.turn - quarter()) % 4 + 8) % 4, m: build.mat }); } else net.build({ do: 'place', p: build.ghost[0] });
}
/** Клавиши стройки. true — клавиша занята строительством */
export function buildKey(c: string): boolean {
  if (c === 'KeyB') { if (!build.on && !canBuild()) { net.onNote?.('Строить можно на базе «Атом-Ойл» — у старой заправки на шоссе'); return true; } toggleBuild(); return true; }
  if (!build.on) return false;
  const n = entries(build.cat).length, step = (k: number) => { build.idx[build.cat] = (build.idx[build.cat] + k + n) % n; build.turn = 0; sfx('tick', 0, 0, 0.5); };
  if (c === 'WheelDown') step(1); else if (c === 'WheelUp') step(-1);
  else if (/^Digit[1-5]$/.test(c)) { build.cat = BUILD_CATS[+c[5] - 1][0]; build.turn = 0; sfx('key', 0, 0, 0.6); }
  else if (c === 'KeyR') { build.turn++; sfx('tick', 0, 0, 0.5); }
  else if (c === 'KeyT') { build.mat = MAT_IDS[(MAT_IDS.indexOf(build.mat) + 1) % MAT_IDS.length]; sfx('key', 0, 0, 0.6); }
  else if (c === 'KeyV') topView(!build.top);
  else if (c === 'KeyF') { const a = build.aim; if (a) { build.paint = nextPaint(a); net.build({ do: 'paint', id: a.id, c: build.paint }); sfx('key', 0, 0, 0.6); } }
  else if (c === 'KeyZ') net.build({ do: 'undo' });
  else if (c === 'KeyX') { if (build.aim) net.build({ do: 'remove', id: build.aim.id }); }
  else if (c === 'KeyE') { const a = build.aim; if (a && a.hp < pieceHp(PIECES[a.t], a.m)) net.build({ do: 'fix', id: a.id }); else return false; }
  else return !['KeyN', 'Tab', 'KeyM'].includes(c);
  return true;
}
/** Предмет базы, которым можно воспользоваться (кровать, сундук, верстак, колокол, вывеска) */
export const nearPiece = () => chosen<Piece>('piece');
source('piece', () => { const q = build.on ? null : closestPiece(); return q ? [{ x: q.x, z: q.z, d: Math.hypot(q.x - net.me.x, q.z - net.me.z), v: q }] : []; });
function closestPiece(): Piece | null {
  if (!net.base.pieces.size || net.vitals.state !== PS.Ok || !inZone(net.me.x, net.me.z, 2)) return null; let best: Piece | null = null, bd = 2.2;
  for (const q of net.base.pieces.values()) { if (!PIECES[q.t].use || Math.abs((q.lv ? levelY(q.lv) : 0) - net.me.y) > 1) continue; const r = Math.hypot(q.x - net.me.x, q.z - net.me.z) - (q.t === 'bed' ? 0.6 : 0); if (r < bd) { bd = r; best = q; } }
  return best;
}
net.onFx(f => { if (f.k !== 'build') return; const r = Math.hypot(f.x - net.me.x, f.z - net.me.z), pan = Math.sin(Math.atan2(f.x - net.me.x, -(f.z - net.me.z)) + look.yaw);
  if (f.what === 'place') sfx(f.t === 'foundation' ? 'land' : 'clank', r, pan, 0.7, 1.15); else if (f.what === 'plan') { sfx('clank', r, pan, 0.9); setTimeout(() => sfx('metalHit', r, pan, 0.7), 160); setTimeout(() => sfx('clank', r, pan, 0.8, 1.2), 340); }
  else if (f.what === 'remove') sfx('grate', r, pan, 0.6, 1.2); else if (f.what === 'fix') sfx('metalHit', r, pan, 0.7); else if (f.what === 'hit') sfx('metalHit', r, pan, 0.8, 0.8); else if (f.what === 'break') sfx('doorSlam', r, pan, 1, 0.8); else sfx('pickup', r, pan); });
(window as any).__build = build;
