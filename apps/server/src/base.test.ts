// База: сетка и опора, цена и склад, обвал, лестница и второй этаж, чертежи, путь врагов, налёт, турели, кровать, сохранение
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { BASE, BLUEPRINTS, BUILT, ENEMIES, DEFAULT_LOOK, DEFAULT_PROFILE, ES, Grid, PIECES, PS, S, SERVER_HZ, basePath, cellCenter, checkPlan, expandPlan, levelY, setBuilt, usedLoad, WORLD, type Piece } from '@db/shared';

function room(ids = ['A']) {
  const r = new WorldRoom() as any; const said: string[] = [];
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.light; r.onCreate();
  for (const id of ids) r.onJoin({ sessionId: id, send: (_: string, m: any) => { for (const f of m?.fx ?? []) if (f.k === 'deny') said.push(f.text); } }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  r.enemies = []; r.mission.lisa = null; r.base.stock = { steel: 900, wood: 900, concrete: 900, screw: 900, copper: 99, cloth: 99, elec: 99, glue: 99 };
  for (const id of ids) at(r.players.get(id), 4, 8); return { r, p: ids.map(id => r.players.get(id)), said };
}
const at = (p: any, gx: number, gz: number, y = 0) => { const [x, z] = cellCenter(gx, gz); p.s = { ...p.s, x, z, y, vx: 0, vy: 0, vz: 0 }; };
const put = (r: any, p: any, t: string, o: any = {}) => { const n = r.base.pieces.size; r.base.on(p, { do: 'place', p: { t, m: 'metal', gx: 4, gz: 4, lv: 0, dir: 0, x: 0, z: 0, rot: 0, ...o } }); return r.base.pieces.size > n ? [...r.base.pieces.values()].at(-1) as Piece : null; };
let seq = 1;
const walk = (r: any, p: any, sec: number, o: any) => { for (let i = 0; i < sec * SERVER_HZ; i++) { for (let k = 0; k < 2; k++) p.queue.push({ seq: seq++, mx: 0, mz: 0, yaw: 0, jump: false, sprint: false, crouch: false, ...o }); r.update(); } };

test('стена без фундамента не ставится, на фундаменте — ставится; материалы списаны; место занято', () => {
  const { r, p: [a], said } = room(); assert.equal(put(r, a, 'wall'), null); assert.match(said.at(-1)!, /опор/i);
  assert.ok(put(r, a, 'foundation')); const s = r.base.stock.steel; assert.ok(put(r, a, 'wall')); assert.equal(r.base.stock.steel, s - 3); assert.equal(put(r, a, 'wall'), null); assert.match(said.at(-1)!, /занято/);
  assert.equal(put(r, a, 'foundation', { gx: 12 }), null); assert.match(said.at(-1)!, /Далеко|Вне базы/);
});
test('не хватает материалов — отказ с причиной; недостающее берётся из карманов', () => {
  const { r, p: [a], said } = room(); r.base.stock = { concrete: 3 }; a.inv.steel = 0; assert.equal(put(r, a, 'foundation'), null); assert.match(said.at(-1)!, /сталь 1/i);
  a.inv.steel = 2; assert.ok(put(r, a, 'foundation')); assert.equal(a.inv.steel, 1); assert.equal(r.base.stock.concrete, 0);
});
test('вынос перекрытия — до двух клеток; снёс опору — рухнуло и вернулось на склад', () => {
  const { r, p: [a], said } = room(); put(r, a, 'foundation'); const w = put(r, a, 'wall', { gz: 5 })!; assert.ok(put(r, a, 'floor', { lv: 1 })); assert.ok(put(r, a, 'floor', { lv: 1, gx: 5 })); assert.ok(put(r, a, 'floor', { lv: 1, gx: 6 }));
  assert.equal(put(r, a, 'floor', { lv: 1, gx: 7 }), null); assert.match(said.at(-1)!, /опор/i);
  const n = r.base.stock.steel; r.base.on(a, { do: 'remove', id: w.id }); assert.equal(r.base.pieces.size, 1, 'остался фундамент'); assert.equal(r.base.stock.steel, n + 3 + 6, 'свежее — возврат целиком');
});
test('второй этаж: по лестнице подняться, стоять на перекрытии, под ним ходить', () => {
  const { r, p: [a] } = room(); for (const gz of [3, 4, 5]) put(r, a, 'foundation', { gz }); put(r, a, 'wall', { gz: 3 }); put(r, a, 'wall', { gz: 3, dir: 1 });
  assert.ok(put(r, a, 'floor', { gz: 3, lv: 1 })); assert.ok(put(r, a, 'stairs', { gz: 4 })); assert.equal(put(r, a, 'floor', { gz: 4, lv: 1 }), null, 'над лестницей — проём');
  at(a, 4, 5); walk(r, a, 1.5, { mz: -1 }); assert.ok(Math.abs(a.s.y - levelY(1)) < 0.05, `наверху: y=${a.s.y} z=${a.s.z}`); assert.ok(a.s.z < cellCenter(4, 3)[1] + 1.2);
  at(a, 4, 3); walk(r, a, 0.3, {}); assert.ok(a.s.y < 0.3, `под перекрытием: ${a.s.y}`); walk(r, a, 0.4, { jump: true }); assert.ok(a.s.y < 1.5);
});
test('стена держит человека и луч; окно луч пропускает; сквозь человека не построить', () => {
  const { r, p: [a], said } = room(); put(r, a, 'foundation'); put(r, a, 'wall'); const [x, z] = cellCenter(4, 4);
  at(a, 4, 4); a.s.z = z; walk(r, a, 1, { mz: -1 }); assert.ok(a.s.z > z - 1 + 0.3, `у стены: ${a.s.z - z}`);
  assert.equal(r.los(x, z, x, z - 3), false); put(r, a, 'window', { gz: 5 }); assert.equal(r.los(x, z, x, z + 3), true);
  a.s.x = x - 1; a.s.z = z; assert.equal(put(r, a, 'wall', { dir: 1 }), null); assert.match(said.at(-1)!, /Мешает: A/);
});
test('все чертежи ставятся на пустую базу в любом повороте и укладываются в нагрузку', () => {
  for (const id of Object.keys(BLUEPRINTS)) for (let k = 0; k < 4; k++) { const l = expandPlan(id, 5, 5, k, 'wood'), c = checkPlan(l, new Grid([])); assert.ok(c.ok, `${id}/${k}: ${c.why}`); }
  const { r, p: [a] } = room(); r.base.on(a, { do: 'plan', id: 'bedroom', gx: 3, gz: 3, r: 0, m: 'wood' }); assert.equal(r.base.pieces.size, expandPlan('bedroom', 3, 3, 0, 'wood').length); assert.ok(usedLoad(r.base.pieces.values()) < BASE.budget);
  r.base.on(a, { do: 'undo' }); assert.equal(r.base.pieces.size, 0, 'отмена чертежа целиком');
});
test('путь врага: в обход через дверь; глухой дом — ломает стену', () => {
  const { r, p: [a] } = room(); put(r, a, 'foundation'); for (const o of [{}, { gz: 5 }, { dir: 1 }]) put(r, a, 'wall', o); put(r, a, 'door', { gx: 5, dir: 1 });
  const [x, z] = cellCenter(4, 4), out = cellCenter(2, 4); assert.equal(basePath(out[0], out[1], x, z)!.wall, undefined); at(a, 4, 4, 0.15);
  const e = r.spawnAt({ ...ENEMIES.ghoul, dmg: 0 }, out[0], out[1]); e.alert = 999; e.state = ES.Chase; for (let i = 0; i < 8 * SERVER_HZ; i++) r.update(); assert.ok(Math.hypot(e.x - x, e.z - z) < 1.9, `вошёл через дверь: ${e.x - x}, ${e.z - z}`); assert.equal(r.base.pieces.size, 5);
  const door = [...r.base.pieces.values()].find((q: any) => q.t === 'door') as Piece; r.base.on(a, { do: 'remove', id: door.id }); put(r, a, 'wall', { gx: 5, dir: 1 }); r.enemies = [];
  const g = r.spawnAt(ENEMIES.ghoul, out[0], out[1]); g.alert = 999; g.state = ES.Chase; for (let i = 0; i < 40 * SERVER_HZ && r.base.pieces.size === 5; i++) { a.hp = a.maxHp; r.update(); } assert.equal(r.base.pieces.size, 4, 'проломил стену');
});
test('турель стреляет только с током; налёт по колоколу, победа — награда', () => {
  const { r, p: [a] } = room(); const [x, z] = cellCenter(4, 4); assert.ok(put(r, a, 'turret', { x, z })); r.base.update(1.1); assert.equal(r.enemies.length, 0, 'без тока молчит');
  put(r, a, 'generator', { x: x + 3, z }); r.base.update(1.1); assert.ok(r.enemies[0]?.ally); const bell = put(r, a, 'bell', { x: x - 2, z })!; at(a, 4, 4); a.s.x = x - 1; a.s.z = z + 1.2; r.base.on(a, { do: 'use', id: bell.id });
  assert.ok(r.base.raid?.left >= 3); const caps = a.inv.caps ?? 0; for (const e of r.enemies) if (e.tag === 'raid') e.state = ES.Dead; r.base.update(0.1); assert.equal(r.base.raid, null); assert.ok(a.inv.caps > caps);
});
test('кровать — точка возрождения; база переживает сохранение', () => {
  const { r, p: [a] } = room(); const [x, z] = cellCenter(4, 4), bed = put(r, a, 'bed', { x, z })!; a.s.x = x + 1.2; a.s.z = z; r.base.on(a, { do: 'use', id: bed.id }); a.state = PS.Dead; a.s.x = 540; a.s.z = 90; r.respawn(a); assert.ok(Math.hypot(a.s.x - x, a.s.z - z) < 2.5, `${a.s.x} ${a.s.z}`);
  const save = JSON.parse(JSON.stringify(r.mission.saveState())); const o = room(); o.r.mission.restore(save); assert.equal(o.r.base.pieces.size, 1); assert.equal(PIECES[[...o.r.base.pieces.values()][0].t].id, 'bed'); assert.ok(WORLD.boxes.some(b => b.pid === bed.id));
});
test('куча завала даёт материалы и потом восстанавливается; мусор из сети не роняет сервер', () => {
  const { r, p: [a] } = room(); const w = r.base.stock.wood; r.base.pile(a, 'pile0'); assert.equal(r.base.stock.wood, w + 14); r.base.pile(a, 'pile0'); assert.equal(r.base.stock.wood, w + 14);
  for (const m of [null, {}, { do: 'place' }, { do: 'place', p: { t: '__proto__' } }, { do: 'plan', id: 'constructor' }, { do: 'stock', item: 'x', n: 1e9 }, { do: 'place', p: { t: 'bed', x: NaN, z: 'q', rot: Infinity } }, { do: 'text', id: -1 }]) r.base.on(a, m);
  assert.equal(r.base.pieces.size, 0); setBuilt([]); assert.equal(BUILT.boxes.length, 0);
});
test('покраска: видна всем, сохраняется, чужой номер краски и дальняя стена не проходят', () => {
  const { r, p: [a], said } = room(); put(r, a, 'foundation'); const w = put(r, a, 'wall')!, sent: any[] = []; r.broadcast = (t: string, m: any) => sent.push([t, structuredClone(m)]);
  r.base.on(a, { do: 'paint', id: w.id, c: 2 }); assert.equal(sent.find(([t]) => t === 'base')?.[1].add[0].c, 2);
  const save = JSON.parse(JSON.stringify(r.base.save())); r.base.restore(save); assert.equal(r.base.pieces.get(w.id).c, 2, 'после загрузки');
  r.base.on(a, { do: 'paint', id: w.id, c: 1e9 }); assert.ok(r.base.pieces.get(w.id).c < 20); r.base.on(a, { do: 'paint', id: w.id, c: 'x' }); assert.equal(r.base.pieces.get(w.id).c, undefined, 'смыли');
  at(a, 4, 30); r.base.on(a, { do: 'paint', id: w.id, c: 3 }); assert.equal(r.base.pieces.get(w.id).c, undefined); assert.match(said.at(-1)!, /Далеко/);
});
