// Серверные тесты радиации (А1): бочки, буря, пороги, 1000 рад без ревайва, Рад-Щит/Рад-Вон, кооп-укол, доктор, сохранения.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, PS, RAD_SPOTS, S, INTERACT } from '@db/shared';

function mkRoom(stage = S.hub, saveDir: string | null = null) {
  WorldRoom.saveDir = saveDir; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = stage;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (sid: string, heroId = '') => { const c = { sessionId: sid, send: () => {} }; r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId }); return { c, p: r.players.get(sid) }; };
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < Math.ceil(sec * 30); i++) r.update(); };

test('радиация: бочка копит дозу, Рад-Щит снижает набор, буря в укрытии не бьёт', () => {
  const { r, join } = mkRoom();
  const { p: a } = join('A'), { p: b } = join('B');
  const barrel = RAD_SPOTS.find(s => s.kind === 'barrel')!;
  a.s = { ...a.s, x: barrel.x, z: barrel.z };
  b.s = { ...b.s, x: barrel.x, z: barrel.z };
  b.inv.radshield = 1;
  r.useItem('B', 'radshield');
  assert.ok(b.radShieldT > 100, 'Рад-Щит активен');
  run(r, 2.1);
  assert.ok(a.rads > 8, `у бочки без щита рад растёт (${a.rads})`);
  assert.ok(b.rads > 0 && b.rads < a.rads * 0.7, `щит снижает дозу (${b.rads} vs ${a.rads})`);

  // буря: на открытом месте растёт, в доме №15 — нет
  a.rads = 0; b.rads = 0; b.radShieldT = 0;
  a.s = { ...a.s, x: 505, z: 30 };
  b.s = { ...b.s, x: 470, z: 110 };
  r.mission.events.start('storm', [506, 32]);
  run(r, 2.1);
  assert.ok(a.rads > 5, 'в бурю снаружи рад растёт');
  assert.equal(b.rads, 0, 'под крышей рад не растёт');
});

test('радиация: 1000 рад → падение без ревайва и возрождение с 500 рад', () => {
  const { r, join } = mkRoom();
  const { p: a } = join('A'), { p: b } = join('B');
  a.s = { ...a.s, x: 500, z: 40 }; b.s = { ...b.s, x: 500.5, z: 40 };
  r.setRads(a, 1000);
  assert.equal(a.state, PS.Down);
  assert.equal(a.noRevive, true);
  // напарник пытается поднять — не получается
  b.reviveHeld = 1;
  run(r, 4.5);
  assert.equal(a.state, PS.Down, 'при 1000 рад поднять нельзя');
  assert.equal(a.revive, 0);
  // через 6 с возрождается сам с 500 рад и урезанным макс. ХП
  run(r, 2.5);
  assert.equal(a.state, PS.Ok);
  assert.equal(a.rads, 500);
  assert.equal(a.noRevive, false);
  assert.ok(a.maxHp < a.baseMaxHp, '500 рад съедают 25% макс. ХП');
});

test('радиация: Рад-Вон снимает 150, кооп-укол лечит друга, Бинт выводит за крышки, лужа и еда', () => {
  const { r, join } = mkRoom();
  const { p: a } = join('A'), { p: b } = join('B');
  a.s = { ...a.s, x: 500, z: 40 }; b.s = { ...b.s, x: 501, z: 40 };
  r.setRads(a, 300); a.inv.radaway = 2;
  r.useItem('A', 'radaway');
  run(r, 10.5);
  assert.ok(Math.abs(a.rads - 150) < 2, `ожидали ~150, получили ${a.rads}`);

  // кооп-укол другу
  r.setRads(b, 200);
  r.injectItem('A', 'radaway', 'B');
  run(r, 10.5);
  assert.ok(Math.abs(b.rads - 50) < 2, `после укола друга ожидали ~50, получили ${b.rads}`);

  // мясо рака добавляет 15 рад
  b.hp = 10; b.inv.crabmeat = 1;
  r.useItem('B', 'crabmeat');
  assert.ok(Math.abs(b.rads - 65) < 2, 'мясо рака +15 рад');

  // лужа даёт грязную воду
  const puddle = INTERACT.find(i => i.id.startsWith('puddle_'))!;
  a.s = { ...a.s, x: puddle.x, z: puddle.z };
  r.mission.startUse(a, puddle.id);
  run(r, 1.5);
  assert.equal(a.inv.dirty_water, 1);

  // доктор Бинт выводит радиацию за крышки
  const bint = INTERACT.find(i => i.shop === 'bint')!;
  a.s = { ...a.s, x: bint.x, z: bint.z };
  a.inv.caps = 500;
  r.docCure('A');
  assert.equal(a.rads, 0);
  assert.ok(a.inv.caps < 500);
});

test('радиация: сохраняется и загружается у хоста', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-rad-'));
  const s1 = mkRoom(S.hub, dir);
  const { c, p } = s1.join('A', 'hero-rad-1111');
  s1.r.setRads(p, 420);
  s1.r.onLeave(c); s1.r.onDispose();

  const s2 = mkRoom(S.hub, dir);
  const { p: p2 } = s2.join('A2', 'hero-rad-1111');
  assert.equal(p2.rads, 420);
  assert.ok(p2.maxHp < p2.baseMaxHp);
  WorldRoom.saveDir = null;
});
