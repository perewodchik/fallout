// Полиш, раздел А: где встают после гибели и что нельзя повторять бесконечно (docs/polish/PLAN.md, А2, А4, А7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, ENEMIES, ES, PLATEAU, PS, S, SAFE_SPOTS, V189, WORLD, levelAt, nearBoxes, pw, wantedFlag } from '@db/shared';

function room(ids = ['A']) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const ps = ids.map(id => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); });
  return { r, ps, p: ps[0] };
}
const chips = (p: any) => p.inv.v189_chips ?? 0;

test('погиб в убежище — встал у его входа', () => {
  const { r, p } = room();
  r.mission.teleport(p, V189.hotelIn); r.update(); r.mission.teleport(p, [V189.hotelIn[0] + 12, V189.hotelIn[1]]); r.update();
  p.state = PS.Dead; r.respawn(p); assert.equal(levelAt(p.s.x), 7); assert.ok(Math.hypot(p.s.x - V189.hotelIn[0], p.s.z - V189.hotelIn[1]) < 1);
});
const dist = (p: any, x: number, z: number) => Math.hypot(p.s.x - x, p.s.z - z), spot = (id: string) => SAFE_SPOTS.find(q => q.id === id)!;
const fall = (r: any, p: any, x: number, z: number) => { r.mission.teleport(p, [x, z]); r.updatePlayers?.(); p.state = PS.Dead; r.respawn(p); };
test('погиб наверху — встал у ближайшего посёлка, где уже был, а не у моста Брода (механики 1.6)', () => {
  const { r, p } = room(), gora = spot('gora'), key = spot('klyuch');
  fall(r, p, 1240, 90); assert.ok(dist(p, gora.x, gora.z) > 300, 'в Горе ещё не были');
  r.mission.teleport(p, [1330, 60]); for (let i = 0; i < 60; i++) r.update(); assert.equal(r.mission.flags.been_gora, true);
  fall(r, p, 1240, 90); assert.ok(dist(p, gora.x, gora.z) < 3, `${p.s.x}, ${p.s.z}`);
  r.mission.flags[wantedFlag('gora')] = true; fall(r, p, 1240, 90); assert.ok(dist(p, gora.x, gora.z) > 300, 'где разыскивают — не вставать'); r.mission.flags[wantedFlag('gora')] = false;
  fall(r, p, 480, 200); assert.ok(dist(p, spot('hills').x, spot('hills').z) < 3, 'Холмы открыты всегда'); assert.ok(dist(p, key.x, key.z) > 100);
});
test('погиб наверху, напарник рядом и не в бою — встал к нему; напарник дерётся — в посёлок', () => {
  const { r, ps: [a, b] } = room(['A', 'B']); r.mission.teleport(b, [900, 300]); fall(r, a, 930, 320); assert.ok(dist(a, 900, 300) < 3);
  const e = r.spawnAt(ENEMIES.ghoul, 905, 305); e.state = ES.Chase; fall(r, a, 930, 320); assert.ok(dist(a, 900, 300) > 50);
});
test('погиб в «Прогрессе» — встал у Арки со своей стороны стены', () => {
  const { r, p } = room(), [ax, az] = pw(0, PLATEAU.wall.z1);
  fall(r, p, ...pw(20, 170)); assert.ok(dist(p, ax, az) < 20 && p.s.z > az, 'трущобы'); fall(r, p, ...pw(20, 20)); assert.ok(dist(p, ax, az) < 20 && p.s.z < az, 'Выставка');
});
test('безопасные точки стоят на свободном месте', () => {
  for (const q of SAFE_SPOTS) for (const dx of [-0.8, 0.8]) for (const dz of [0, 1.4]) { const x = q.x + dx, z = q.z + dz;
    const hit = nearBoxes(WORLD.boxes, x, z).find(b => !b.slab && !b.y && b.h > 0.35 && Math.abs(b.x - x) < b.w / 2 + 0.3 && Math.abs(b.z - z) < b.d / 2 + 0.3); assert.equal(hit, undefined, `${q.id} ${x}, ${z}: ${JSON.stringify(hit)}`); }
});
test('спор Крупье: взятка один раз, итог — по большинству', () => {
  const { r, p } = room(), v = r.vaults; for (let i = 0; i < 5; i++) v.v189ResolveDispute(p, 1, 'bribe');
  assert.equal(chips(p), 60); v.v189ResolveDispute(p, 2, 'fair'); assert.notEqual(v.quests.q189_croupier?.status, 'done'); v.v189ResolveDispute(p, 3, 'fair');
  assert.equal(v.flags.v189_croupier, 'fair');
});
test('ипподром: новая ставка возвращает прежнюю, забег без ставки задание не закрывает', () => {
  const { r, p } = room(), v = r.vaults; p.inv.v189_chips = 100; v.v189PlaceBet(p, 1, 40); v.v189PlaceBet(p, 2, 10); assert.equal(chips(p), 90);
  v.v189Bets.clear(); v.v189RunRace(p); assert.notEqual(v.quests.q189_races?.status, 'done');
});
test('печать облигаций: три партии в день', () => {
  const { r, p } = room(), u = r.legends.union; p.inv.union_print_plate = 1; const got = [1, 2, 3, 4].map(() => u.r02PrintCounterfeit(p));
  assert.deepEqual(got, [true, true, true, false]); r.worldDay++; assert.equal(u.r02PrintCounterfeit(p), true);
});
test('L09: раскрыли у ворот — на другой день можно снова, но труднее; общак без прикрытия закрыт', () => {
  const { r, p } = room(), md = r.legends.mednogorsk; (md as any).l09HasDisguise = (md as any).l09WearingMask = true; md.l09GateBlown(); assert.ok(md.l09Blown);
  md.update(0.1); assert.ok(md.l09Blown, 'в тот же день — нет'); r.worldDay++; md.update(0.1); assert.ok(!md.l09Blown); assert.equal(r.mission.towns.startNode('wheel_rzhavy'), 'again');
  r.mission.towns.endDialog('wheel_rzhavy', 'l09_gate_again', p); assert.ok(md.l09Active); assert.equal(md.l09Suspicion, 50);
  const b = room(), m2 = b.r.legends.mednogorsk; b.p.inv.king_key = 1; m2.l09LootStash(b.p); assert.ok(!m2.l09StashLooted);
  b.r.mission.flags.kingDead = true; m2.l09LootStash(b.p); assert.ok(m2.l09StashLooted);
});
