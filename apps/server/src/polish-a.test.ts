// Полиш, раздел А: где встают после гибели и что нельзя повторять бесконечно (docs/polish/PLAN.md, А2, А4, А7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, PS, S, V189, levelAt } from '@db/shared';

function room(ids = ['A']) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const ps = ids.map(id => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); });
  return { r, ps, p: ps[0] };
}
const chips = (p: any) => p.inv.v189_chips ?? 0;

test('погиб в убежище — встал у его входа; погиб наверху — как раньше', () => {
  const { r, p } = room(); const [hx, hz] = [p.s.x, p.s.z];
  r.mission.teleport(p, V189.hotelIn); r.update(); r.mission.teleport(p, [V189.hotelIn[0] + 12, V189.hotelIn[1]]); r.update();
  p.state = PS.Dead; r.respawn(p); assert.equal(levelAt(p.s.x), 7); assert.ok(Math.hypot(p.s.x - V189.hotelIn[0], p.s.z - V189.hotelIn[1]) < 1);
  r.mission.teleport(p, [600, 0]); r.update(); r.respawn(p); assert.ok(Math.hypot(p.s.x - hx, p.s.z - hz) < 6, 'на поверхности — хаб');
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
test('L09: раскрыли у ворот — на другой день можно снова; общак без прикрытия закрыт', () => {
  const { r, p } = room(), md = r.legends.mednogorsk; md.l09HasDisguise = true; md.l09GateBlown(); assert.ok(md.l09Blown);
  md.update(0.1); assert.ok(md.l09Blown, 'в тот же день — нет'); r.worldDay++; md.update(0.1); assert.ok(!md.l09Blown); md.l09PassGate(p, 0); assert.ok(md.l09Active);
  const b = room(), m2 = b.r.legends.mednogorsk; b.p.inv.king_key = 1; m2.l09LootStash(b.p); assert.ok(!m2.l09StashLooted);
  b.r.mission.flags.kingDead = true; m2.l09LootStash(b.p); assert.ok(m2.l09StashLooted);
});
