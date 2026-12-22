// «Начать заново» очищает мир целиком; L02 начинается с радио браслета и попадает в журнал; навык «Вождение» бережёт кузов
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { CH1_LAST, DEFAULT_LOOK, DEFAULT_PROFILE, OKO_POS, S, sideQuests } from '@db/shared';

function room(stage: number, ...ids: string[]) {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = stage; r.onCreate(); WorldRoom.startStage = S.alarm;
  for (const id of ids) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, p: (id: string) => r.players.get(id) };
}

test('начать заново: легенды, убежища и отложенное сброшены, счёт героя остаётся', () => {
  const { r, p } = room(S.hub, 'A');
  r.legends.set('izdelie_bomb', 'sun'); r.vaults.setFlag('v163_outcome', 'executed'); r.legends.scheduleIn('x', 2, 0, { kind: 'x' });
  r.legends.tapes.found.push('zotov_tape'); r.legends.show.statsOf(p('A')).carCrashes = 3;
  r.mission.restart();
  assert.equal(r.legends.flags.izdelie_bomb, undefined); assert.notEqual(r.vaults.flags.v163_outcome, 'executed');
  assert.equal(r.legends.delayed.length, 0); assert.ok(!r.legends.tapes.found.includes('zotov_tape'));
  assert.equal(r.legends.show.statsOf(p('A')).carCrashes, 3);
  for (let i = 0; i < 40; i++) r.update();   // мир с новыми контроллерами живёт дальше
});

test('L02: стук в радио — пеленг вдвоём — «Око» в журнале; плёнку Зотова без плёнки не отправить', () => {
  const { r, p } = room(S.hub, 'A', 'B'), med = r.legends.mednogorsk, a = p('A'), b = p('B');
  const j = () => sideQuests({ flags: r.mission.flags, legends: r.legends.flags } as any).find(q => q.id === 'l02');
  assert.equal(j(), undefined);
  med.on(a, { do: 'l02_open_df' }); assert.equal(j()!.step, 'find'); assert.equal(j()!.at.length, 0, 'источник не выдаём');
  a.s = { ...a.s, x: OKO_POS.x - 260, z: OKO_POS.z + 40 }; b.s = { ...b.s, x: OKO_POS.x + 20, z: OKO_POS.z + 260 };
  med.on(a, { do: 'l02_df_measure' }); med.on(b, { do: 'l02_df_measure' });
  assert.ok(r.legends.flags.oko_found); assert.equal(j()!.step, 'bunker'); assert.equal(j()!.at.length, 1);
  med.on(a, { do: 'l02_bunker_open', blast: true }); assert.equal(j()!.step, 'dish');
  med.l02Locked = true; r.legends.set('oko_restored', true); assert.equal(j()!.step, 'reply');
  med.on(a, { do: 'l02_reply', kind: 'zotov_tape' }); assert.ok(!r.legends.flags.oko_answered, 'плёнки нет — не отправить');
  r.legends.tapes.found.push('zotov_tape');
  med.on(a, { do: 'l02_reply', kind: 'zotov_tape' }); assert.ok(j()!.done);
});

test('«Вождение» и перк за М03 снижают урон кузову от ударов', () => {
  assert.ok(S.hub > CH1_LAST); const { r, p } = room(S.hub, 'A'), c = r.garage.cars[0]; c.seats[0] = 'A';
  p('A').profile = { ...DEFAULT_PROFILE, tags: ['Ремонт', 'Медицина', 'Торговля'] }; const plain = r.garage.care(c);
  p('A').profile = { ...DEFAULT_PROFILE, tags: ['Вождение', 'Медицина', 'Торговля'] }; const driver = r.garage.care(c);
  r.legends.flags.perk_driving = true; const perk = r.garage.care(c);
  assert.ok(driver < plain && perk < driver && perk > 0.4, `${plain} ${driver} ${perk}`);
});
