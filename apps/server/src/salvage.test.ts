// Добыча по дороге: места свободны и доступны, общак закрыт, пока живы хозяева; обобранное пустеет и потом снова полно. Жители замечают стрельбу.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { ALL_DIGS, CAMPS, DEFAULT_LOOK, DEFAULT_PROFILE, DIGS, DIGS_AT, DIG_INTERACT, ES, ITEMS, PS, S, WORLD, asphaltDist, digFlag, pushOut, terrainAt } from '@db/shared';
function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = false; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const join = (id: string) => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); };
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * 30; i++) { for (const p of r.players.values()) { p.hp = p.maxHp; p.state = PS.Ok; } r.update(); } };

test('мест хватает, они вдоль дорог, свободны и не на асфальте; добыча — настоящие предметы', () => {
  assert.ok(CAMPS.length >= 8, `лагерей ${CAMPS.length}`); assert.ok(DIGS_AT.length >= 35, `мест ${DIGS_AT.length}`); assert.ok(CAMPS.some(c => c.kind === 'nest'));
  for (const d of ALL_DIGS) assert.ok(asphaltDist(d.x, d.z) > 2, d.id);
  for (const i of DIG_INTERACT) { const n = { x: i.x, z: i.z, y: terrainAt(i.x, i.z) }; pushOut(n, WORLD.boxes, 0.35); assert.ok(Math.hypot(n.x - i.x, n.z - i.z) < 0.35, `не встать: ${i.id} ${n.x - i.x} ${n.z - i.z}`); }
  for (const k of Object.values(DIGS)) for (const [id] of k.loot) assert.ok(ITEMS[id], id);
});
test('общак открывается после хозяев; потом пусто, а через время — снова', () => {
  const { r, join } = room(), p = join('A'), d = CAMPS.find(c => c.kind === 'camp')!, it = DIG_INTERACT.find(i => i.id === `dig_${d.id}`)!;
  const at = (x: number, z: number) => { p.s = { ...p.s, x, z, y: terrainAt(x, z), vx: 0, vz: 0 }; };
  at(d.x + 70, d.z); run(r, 3); const crew = r.enemies.filter((e: any) => e.tag.startsWith(`wild:${d.id}`)); assert.ok(crew.length >= 3, `хозяев ${crew.length}`);
  at(it.x, it.z); r.mission.startUse(p, it.id); assert.ok(!p.use, 'при хозяевах не вскрыть');
  for (const e of r.enemies) { e.hp = 0; e.state = ES.Dead; } const steel = p.inv.steel ?? 0; at(it.x, it.z); r.mission.startUse(p, it.id); run(r, it.hold + 0.5); assert.ok(r.mission.flags[digFlag(d.id)]); assert.ok((p.inv.steel ?? 0) > steel);
  r.mission.startUse(p, it.id); assert.ok(!p.use, 'уже пусто'); r.mission.salvage.wait.set(d.id, 2); run(r, 4); assert.ok(r.mission.flags[digFlag(d.id)], 'не на глазах'); at(500, 60); run(r, 3); assert.ok(!r.mission.flags[digFlag(d.id)]);
});
test('житель пугается выстрела рядом и здоровается при встрече', () => {
  const { r, join } = room(), p = join('A'); p.s = { ...p.s, x: 336.5, z: 562.2, y: 0, vx: 0, vz: 0 }; const seen: any[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') seen.push(...m.fx); };
  run(r, 2); r.mission.folk.noise(p); run(r, 0.3);
  assert.ok(seen.some(f => f.k === 'folk' && f.mood === 'greet'), 'приветствие'); assert.ok(seen.some(f => f.k === 'folk' && f.mood === 'scared'), 'испуг');
});
