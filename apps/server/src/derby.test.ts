// «Яма» у «Колеса»: окрик, разговор, заезд, схватка с машинами, награда каждому, проигрыш, пустой въезд, загрузка посреди заезда
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUKSA, DERBY_PAY, ES, PIT, RIG_SPOTS, SERVER_HZ, WORLD, carBlobs, floorAt, inPit, pushOut, rigCount, sideQuests, CARS } from '@db/shared';
import { room } from './storyRoom.ts';

type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: floorAt(x, z), vx: 0, vz: 0 }; };
const step = (o: R) => sideQuests({ flags: o.f, legends: o.w } as any).find(q => q.id === 'derby')?.step;
const rigs = (o: R) => o.r.enemies.filter((e: any) => e.tag === 'derby_rig' && e.state !== ES.Dead);
const start = (names: string[]) => { const o = room(names); o.f.wheel_ally = true; for (const p of o.ps) { p.hp = p.maxHp = 1e6; put(p, BUKSA[0] + 2, BUKSA[1]); } run(o, 0.7); assert.equal(step(o), 'meet'); o.r.mission.towns.derby.dialogEnd('derby_go'); assert.equal(step(o), 'enter'); return o; };
const drive = (o: R) => { const c = o.r.garage.cars.find((c: any) => c.type !== 'bus' && !o.r.garage.dead(c)); c.s = { ...c.s, x: 330, z: 62, y: floorAt(330, 62), yaw: Math.PI / 2, vx: 0, vz: 0 }; c.hp = c.def.hp; c.seats = c.seats.map((_: string, i: number) => o.ps[i]?.id ?? ''); return c; };

test('места соперников и въезд свободны, машина проходит в ворота', () => {
  const free = (x: number, z: number, yaw: number) => carBlobs({ x, z, yaw }, CARS.bus).every(b => { const p = { x: b.x, z: b.z, y: floorAt(b.x, b.z) }; pushOut(p, WORLD.boxes, b.r); return Math.hypot(p.x - b.x, p.z - b.z) < 0.05; });
  for (const [x, z, yaw] of RIG_SPOTS) { assert.ok(inPit(x, z, 2)); assert.ok(carBlobs({ x, z, yaw }, CARS.sand).every(b => { const p = { x: b.x, z: b.z, y: floorAt(b.x, b.z) }; pushOut(p, WORLD.boxes, b.r); return Math.hypot(p.x - b.x, p.z - b.z) < 0.05; }), `${x},${z}`); }
  for (let x = PIT.x1 - 6; x < PIT.x1 + 9; x += 0.5) assert.ok(free(x, 62, Math.PI / 2), `въезд ${x}`);
});
for (const names of [['Вася'], ['Вася', 'Маша']]) test(`заезд до победы: ${names.length}`, () => {
  const o = start(names), c = drive(o); run(o, 0.2); assert.equal(rigs(o).length, rigCount(names.length)); run(o, 3.2); assert.equal(step(o), 'fight');
  const from = rigs(o).map((e: any) => [e.x, e.z]); run(o, 4); assert.ok(rigs(o).some((e: any, i: number) => Math.hypot(e.x - from[i][0], e.z - from[i][1]) > 5), 'соперники едут');
  let worst = c.hp; for (let i = 0; i < 20; i++) { run(o, 1); worst = Math.min(worst, c.hp); for (const e of rigs(o)) assert.ok(inPit(e.x, e.z), 'соперник в яме'); } assert.ok(worst < c.def.hp, 'соперники бьют стоячего'); assert.ok(worst > 0, 'за 24 с стоячую машину не разбили');
  const was = o.ps.map(p => [p.inv.caps ?? 0, p.xp]); for (const e of rigs(o)) o.r.damageEnemy(o.p, e, 9999, 'торс', false); run(o, 0.5);
  assert.ok(o.f.derby_done); assert.equal(step(o), 'done'); o.ps.forEach((p, i) => { assert.equal((p.inv.caps ?? 0) - was[i][0], DERBY_PAY.first.caps, p.name); assert.ok(p.xp > was[i][1]); });
  run(o, 1); o.r.mission.towns.derby.dialogEnd('derby_go'); assert.ok(o.f.derby_on, 'можно ещё');
});
test('машина отряда выбыла — заезд окончен, награды нет, можно снова', () => {
  const o = start(['Вася']), c = drive(o); run(o, 4); c.seats = c.seats.map(() => ''); put(o.p, 345, 50); run(o, 8); assert.ok(!o.f.derby_on); assert.ok(!o.f.derby_done); assert.equal(rigs(o).length, 0); assert.equal(step(o), 'meet'); o.r.mission.towns.derby.dialogEnd('derby_go'); assert.equal(step(o), 'enter');
});
test('никто не заехал: въезд закрывается; загрузка посреди заезда снимает его; Король убит — Ямы нет', () => {
  const o = start(['Вася']); run(o, 92); assert.ok(!o.f.derby_on);
  o.f.derby_on = true; run(o, 0.7); assert.ok(!o.f.derby_on);
  o.f.kingDead = true; o.r.mission.towns.derby.dialogEnd('derby_go'); assert.ok(!o.f.derby_on); assert.equal(step(o), undefined);
});
