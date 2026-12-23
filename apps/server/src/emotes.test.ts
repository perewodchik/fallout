// Эмоции: базовые сразу, остальные за заслуги; гаснут от шага, прицела и урона; «пять» — вдвоём.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { ACHIEVEMENTS, DEFAULT_LOOK, DEFAULT_PROFILE, EMOTES, FIVE, SERVER_HZ, type MsgEmotes } from '@db/shared';
WorldRoom.saveDir = null;
function room() {
  const r = new WorldRoom() as any; let last: MsgEmotes['m'] = {}, t = 1e6; r.now = () => t;
  r.broadcast = (k: string, m: any) => { if (k === 'emotes') last = m.m; }; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = true; r.onCreate();
  for (const id of ['A', 'B']) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const a = r.players.get('A'), b = r.players.get('B'); Object.assign(a.s, { x: 0, y: 0, z: 6 }); Object.assign(b.s, { x: 1.8, y: 0, z: 6 });
  return { r, a, b, on: () => last, run: (s: number) => { for (let i = 0; i < s * SERVER_HZ; i++) { t += 1000 / SERVER_HZ; r.update(); } } };
}
test('базовые открыты всем и гаснут по времени; танец — пока не остановят', () => {
  const { r, a, on, run } = room(); r.emotes.on(a, { e: 'wave' }); run(0.1); assert.equal(on().A.e, 'wave'); run(3); assert.equal(on().A, undefined);
  r.emotes.on(a, { e: 'dance' }); run(20); assert.equal(on().A.e, 'dance'); r.emotes.on(a, { e: '' }); run(0.1); assert.equal(on().A, undefined);
});
test('за заслугу: закрыта, пока заслуги нет; у каждой такой награды есть эмоция с тем же именем', () => {
  const { r, a, on, run } = room(); r.emotes.on(a, { e: 'wings' }); run(0.1); assert.equal(on().A, undefined);
  r.achievements.recOf(a).unlocked.lap_of_honor = 1; r.emotes.on(a, { e: 'wings' }); run(0.1); assert.equal(on().A.e, 'wings');
  for (const x of ACHIEVEMENTS) if (x.reward.emote) assert.equal(EMOTES.find(e => e.ach === x.id)?.name, x.reward.emote);
  assert.equal(EMOTES.filter(e => e.ach).length, ACHIEVEMENTS.filter(x => x.reward.emote).length);
});
test('прерывают урон, прицел и сдвиг', () => {
  for (const f of [(r: any, a: any) => r.hurt(a, 5, -1), (_: any, a: any) => { a.aim = true; }, (_: any, a: any) => { a.s.x += 1; }]) { const { r, a, on, run } = room(); r.emotes.on(a, { e: 'sit' }); run(0.3); assert.ok(on().A); f(r, a); run(0.1); assert.equal(on().A, undefined); }
});
test('«пять»: первый ждёт, второй отвечает — встают лицом к лицу; далеко — не выйдет', () => {
  const { r, a, b, on, run } = room(); r.emotes.on(a, { e: 'five' }); run(0.6); assert.equal(on().A.e, 'five'); r.emotes.on(b, { e: 'five' }); run(0.1);
  assert.equal(on().A.e, 'clap'); assert.equal(on().B.e, 'clap'); assert.ok(Math.abs(b.s.x - a.s.x - FIVE.gap) < 0.05); assert.ok(Math.abs(Math.abs(on().A.yaw - on().B.yaw) - Math.PI) < 0.01); run(1.3); assert.deepEqual(on(), {});
  Object.assign(b.s, { x: 7 }); r.emotes.on(a, { e: 'five' }); run(0.6); r.emotes.on(b, { e: 'five' }); run(0.1); assert.equal(on().B.e, 'five');
});
