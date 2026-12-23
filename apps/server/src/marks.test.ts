// Метка для напарника: кто видит, на что указали, когда гаснет, сколько можно поставить.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { ENEMIES, DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, MARK, type TeamMark } from '@db/shared';
WorldRoom.saveDir = null;

function room() {
  const r = new WorldRoom() as any; let last: TeamMark[] = []; const got: Record<string, number> = {};
  r.broadcast = (t: string, m: any) => { got[t] = (got[t] ?? 0) + 1; if (t === 'marks') last = m.m; }; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = true; r.onCreate();
  for (const id of ['A', 'B']) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const a = r.players.get('A'), b = r.players.get('B'); Object.assign(a.s, { x: 0, y: 0, z: 6 }); Object.assign(b.s, { x: 1.5, y: 0, z: 6 });
  return { r, a, b, marks: () => last, got };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const spot = (x: number, z: number) => ({ k: 'spot', x, y: 0, z });

test('место: метка уходит всем, гаснет сама через 20 с', () => {
  const { r, a, marks } = room(); r.marks.on(a, spot(0, -5)); run(r, 0.1);
  assert.equal(marks().length, 1); assert.equal(marks()[0].by, 'A'); assert.equal(marks()[0].kind, 'spot');
  run(r, MARK.life - 1); assert.equal(marks().length, 1); run(r, 1.5); assert.equal(marks().length, 0);
});
test('дошёл напарник — погасла; поставивший у своих ног её не гасит', () => {
  const { r, a, b, marks } = room(); r.marks.on(a, spot(0, 4.5)); Object.assign(b.s, { x: 0, z: -7 }); run(r, 2); assert.equal(marks().length, 1);
  b.s.x = 0; b.s.z = 3.5; run(r, 0.2); assert.equal(marks().length, 0);
});
test('враг: держится за ним, пока жив; убит — погасла', () => {
  const { r, a, marks } = room(); const e = r.spawnAt(ENEMIES.ghoul, 0, -4, { passive: true }); r.marks.on(a, { ...spot(0, -4), k: 'foe', id: e.id }); run(r, 0.1);
  assert.equal(marks()[0].kind, 'foe'); assert.equal(marks()[0].eid, e.id); assert.equal(marks()[0].name, ENEMIES.ghoul.name);
  e.x = 1; r.damageEnemy(a, e, 999, 'торс', false); run(r, 0.1); assert.equal(marks().length, 0);
});
test('враг ушёл из виду: метка остаётся, где его видели, и гаснет через несколько секунд', () => {
  const { r, a, marks } = room(); const e = r.spawnAt(ENEMIES.ghoul, 0, -4, { passive: true }); r.marks.on(a, { ...spot(0, -4), k: 'foe', id: e.id }); run(r, 0.3);
  r.los = () => false; run(r, 0.4); e.z = -6; run(r, 0.4); assert.equal(marks()[0].seen, false); assert.equal(marks()[0].z, -4); run(r, MARK.lost + 0.5); assert.equal(marks().length, 0);
});
test('двойное нажатие — «опасно» на той же метке; у игрока не больше двух; пачкой не поставить', () => {
  const { r, a, b, marks } = room(); r.marks.on(a, spot(0, -5)); run(r, 0.2); r.marks.on(a, { ...spot(0, 0), danger: true }); run(r, 0.1);
  assert.equal(marks().length, 1); assert.equal(marks()[0].danger, true); assert.equal(marks()[0].z, -5);
  for (let i = 0; i < 10; i++) r.marks.on(a, spot(3, -5 + i * 0.1)); run(r, 0.1); assert.equal(marks().length, MARK.max);
  const top = Math.max(...marks().map(m => m.id)); r.marks.on(a, spot(-3, -5)); run(r, 0.05); assert.equal(Math.max(...marks().map(m => m.id)), top, 'запас кончился');
  r.marks.on(b, spot(-3, -5)); run(r, 0.05); assert.equal(marks().length, MARK.max + 1, 'у напарника свой запас');
});
test('чужое и невозможное не ставится: другой уровень, мусор, далёкое; имя цели — с сервера', () => {
  const { r, a, marks } = room(); for (const m of [null, {}, { k: 'foe' }, { k: 'spot', x: NaN, y: 0, z: 0 }, spot(500, 0), { ...spot(0, 0), k: 'взлом' }]) r.marks.on(a, m);
  run(r, 0.1); assert.equal(marks().length, 0);
  r.marks.on(a, { ...spot(0, -5), k: 'item', id: 'нет-такого', name: 'подделка' }); run(r, 0.1); assert.equal(marks()[0].kind, 'spot'); assert.notEqual(marks()[0].name, 'подделка');
});
