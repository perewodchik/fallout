// Флаги легенд видны так же, как флаги сюжета (#050, #062): житель с show-флагом легенды появляется и говорит,
// задания Алтына и «Чужого лица» попадают в журнал.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, INTERACT, SCHOOL, sideQuests } from '@db/shared';

function room() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'a', send: () => {} }, { name: 'a', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, p: r.players.get('a') };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };

test('Юрко: флаг легенды «Ходок начат» открывает разговор с ним', () => {
  const { r, p } = room(), it = INTERACT.find(i => i.id === 'talk_yurko')!;
  p.s = { ...p.s, x: it.x + 1, z: it.z };
  assert.notEqual(r.mission.canUse(p, it), '', 'до начала дела — нет');
  r.legends.set('r03_started', true);
  assert.equal(r.mission.canUse(p, it), '', 'дело начато — можно говорить');
});

test('Алтын: задание появляется, как только отряд вошёл в школу', () => {
  const { r, p } = room(), med = () => r.legends.mednogorsk.view(p.id);
  const ctx = () => ({ flags: r.mission.flags, legends: r.legends.flags, l08: med()?.l08, l09: med()?.l09 });
  assert.ok(!sideQuests(ctx()).some(q => q.id === 'altyn'));
  p.s = { ...p.s, x: SCHOOL.x, z: SCHOOL.z0 + 2 }; run(r, 0.2);
  const q = sideQuests(ctx()).find(q => q.id === 'altyn');
  assert.ok(q, 'в журнале'); assert.equal(q!.step, 'cards'); assert.ok(q!.at.length > 1, 'на карте отмечены перфокарты');
});

test('«Чужое лицо»: Ржавый рассказал про Сыча — задание в журнале, вещи Сыча — следующий шаг', () => {
  const { r, p } = room(), med = () => r.legends.mednogorsk.view(p.id);
  const ctx = () => ({ flags: r.mission.flags, legends: r.legends.flags, l08: med()?.l08, l09: med()?.l09 });
  assert.ok(!sideQuests(ctx()).some(q => q.id === 'borrowed'));
  r.mission.flags.wheel_sych = true;
  assert.equal(sideQuests(ctx()).find(q => q.id === 'borrowed')?.step, 'sych');
  r.legends.mednogorsk.l09LootSych(p);
  assert.equal(sideQuests(ctx()).find(q => q.id === 'borrowed')?.step, 'gate');
});
