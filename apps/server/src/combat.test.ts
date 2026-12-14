// Бой на сервере: попадание с лаг-компенсацией, убийство, опыт, нокдаун и ревайв.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { ENEMIES, PS, ES, DEFAULT_LOOK, DEFAULT_PROFILE, REVIVE_TIME, SERVER_HZ } from '@db/shared';

/** Комната без сети: вызываем методы напрямую */
function room() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; r.onCreate();
  const join = (id: string) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };

test('выстрел в гуля: попадание, 4 выстрела — убит, опыт обоим', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 6; a.s.y = 0;
  r.spawn(ENEMIES.ghoul, 1); const e = r.enemies[0]; e.x = 0; e.z = 0;
  run(r, 0.2);
  e.x = 0; e.z = 0; e.hist = []; run(r, 0.1);
  let fx: any[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') fx.push(...m.fx); };
  for (let i = 0; i < 4; i++) { r.fire('A', { o: [0, 1.4, 6], d: [0, 0, -1], vt: r.now() }); a.nextShot = 0; run(r, 0.05); e.x = 0; e.z = 0; }
  assert.ok(fx.some(f => f.k === 'hit' && f.kill), 'гуль убит');
  assert.equal(e.state, ES.Dead);
  assert.equal(r.players.get('B').xp, ENEMIES.ghoul.xp, 'опыт и напарнику');
  assert.equal(a.ammo, 8);
});

test('лаг-компенсация: попадание туда, где гуль был 200 мс назад', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 6;
  r.spawn(ENEMIES.ghoul, 1); const e = r.enemies[0];
  // гуль стоит, потом идёт вбок по x 15 тиков (0,5 с) по 0,15 м
  e.x = 0; e.z = 0; e.state = ES.Idle;
  for (let i = 0; i < 6; i++) r.update();
  const xs: number[] = [];
  for (let i = 0; i < 15; i++) { e.x += 0.15; e.z = 0; r.update(); xs.push(e.x); }
  const ago = 6, vt = r.now() - ago * (1000 / SERVER_HZ), px = e.hist[e.hist.length - 1 - ago + 1]?.x ?? xs[xs.length - 1 - ago];
  const before = e.hp;
  r.fire('A', { o: [px, 1.4, 6], d: [0, 0, -1], vt });
  assert.ok(e.hp < before, `попал по позиции 200 мс назад (x=${px.toFixed(2)}, сейчас ${e.x.toFixed(2)})`);
  a.nextShot = 0; const hp2 = e.hp;
  r.fire('A', { o: [px, 1.4, 6], d: [0, 0, -1], vt: r.now() - 5000 });   // слишком старое время обрезается до 350 мс — там гуля уже нет
  assert.equal(e.hp, hp2);
  a.nextShot = 0;
  r.fire('A', { o: [px, 1.4, 6], d: [0, 0, -1], vt: r.now() });          // без компенсации — мимо: гуль уже ушёл
  assert.equal(e.hp, hp2);
});

test('нокдаун и ревайв напарником', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'), b = r.players.get('B');
  r.hurt(a, 1000, 1);
  assert.equal(a.state, PS.Down);
  b.s.x = a.s.x + 1; b.s.z = a.s.z; b.reviveHeld = 1;
  run(r, REVIVE_TIME + 0.2);
  assert.equal(a.state, PS.Ok); assert.equal(a.hp, Math.round(a.maxHp * 0.25));
  // никто не поднял — «смерть» и возрождение у входа с полным ХП
  b.reviveHeld = 0; r.hurt(a, 1000, 1); run(r, 30 + 6 + 0.5);
  assert.equal(a.state, PS.Ok); assert.equal(a.hp, a.maxHp);
});

test('мусорный выстрел и выстрел издалека отклоняются', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A');
  r.fire('A', { o: 'x', d: [0, 0, 0] }); r.fire('A', { o: [50, 1, 50], d: [0, 0, -1] }); r.fire('A', null);
  assert.equal(a.ammo, 12);
});
