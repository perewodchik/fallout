// M00: тир и дверь серверной — весь путь вдвоём и в одиночку, казённое сдаётся, сохранение в середине, пропуск.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, ES, S, WORLD, INTERACT, m00Step, pathStep } from '@db/shared';

function room(...ids: string[]) {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.alarm; WorldRoom.prologue = true; r.onCreate(); WorldRoom.prologue = false;
  for (const id of ids) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, m: r.mission, p: (id: string) => r.players.get(id) };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const go = (r: any, id: string, item: string) => { const it = INTERACT.find(i => i.id === item)!, p = r.players.get(id); p.s = { ...p.s, x: it.x, z: it.z }; r.mission.startUse(p, item); return p; };
const clear = (r: any, p: any) => { for (const e of [...r.enemies]) if (e.state !== ES.Dead) r.damageEnemy(p, e, 999, 'торс', false); };

test('M00 вдвоём: тир, отбой, рычаг и код, кассета, тревога', () => {
  const { r, m, p } = room('A', 'B'); const before = { ...p('A').inv }, xp = p('A').xp;
  assert.equal(m00Step(m.flags), 'kit'); assert.deepEqual(WORLD.m00, ['range', 'server', 'reactor']);
  go(r, 'A', 'm00_rack'); run(r, 0.6); assert.equal(p('A').inv.pistol10, 1); assert.equal(m00Step(m.flags), 'kit', 'ждём второго');
  go(r, 'B', 'm00_rack'); run(r, 0.6); assert.equal(m00Step(m.flags), 'shot'); assert.equal(r.enemies.length, 6);
  clear(r, p('A')); run(r, 0.1); assert.equal(m00Step(m.flags), 'fist');
  clear(r, p('B')); run(r, 0.1); assert.equal(m00Step(m.flags), 'nade');
  p('A').inv.nade = 0; run(r, 4); assert.ok(p('A').inv.nade > 0, 'промахнулся — Хват даёт ещё, даже если у напарника гранаты есть');
  clear(r, p('A')); run(r, 0.1); assert.equal(m00Step(m.flags), 'night');
  assert.deepEqual(p('A').inv, before, 'казённое сдано'); assert.equal(p('A').xp, xp, 'за мишени опыта нет');
  run(r, 4.2); assert.equal(m00Step(m.flags), 'code'); assert.deepEqual(WORLD.m00, ['server', 'reactor']);
  go(r, 'A', 'stairs3'); assert.equal(p('A').ride ?? null, null, 'на жилой уровень ночью нельзя');
  go(r, 'A', 'm00_journal'); run(r, 1.2); assert.equal(m00Step(m.flags), 'door');
  go(r, 'A', 'm00_panel'); run(r, 4); assert.equal(m00Step(m.flags), 'door', 'без рычага код не вводится');
  go(r, 'B', 'm00_lever'); go(r, 'A', 'm00_panel'); run(r, 1.5); p('B').use = null; run(r, 3); assert.equal(m00Step(m.flags), 'door', 'рычаг отпустили — панель погасла');
  go(r, 'B', 'm00_lever'); go(r, 'A', 'm00_panel'); run(r, 3.2); assert.equal(m00Step(m.flags), 'tape'); assert.deepEqual(WORLD.m00, ['reactor']);
  go(r, 'A', 'm00_tape'); run(r, 2); assert.equal(m.flags.m00, true); assert.equal(r.enemies.filter((e: any) => e.def.id === 'guardb').length, 0);
  run(r, 7); assert.ok(!Object.keys(m.flags).some(k => k.startsWith('m00'))); assert.equal(m.stage, S.alarm); assert.deepEqual(WORLD.m00, []);
  assert.ok(r.enemies.some((e: any) => e.def.id === 'guardb'), 'охрана в тоннеле'); assert.ok(!p('A').inv.pistol10);
});

test('M00 в одиночку: пропуск тира, рычаг на клине; свой пистолет не отбирают', () => {
  const { r, m, p } = room('A'); p('A').inv.pistol10 = 1; p('A').inv.ammo10 = 5;
  go(r, 'A', 'm00_rack'); run(r, 0.6); assert.equal(p('A').inv.ammo10 + p('A').ammo, 36 + p('A').ammo);
  go(r, 'A', 'm00_skip'); run(r, 2.7); assert.equal(m00Step(m.flags), 'night'); assert.equal(p('A').inv.pistol10, 1); assert.equal(p('A').inv.ammo10, 5);
  run(r, 4.2); go(r, 'A', 'm00_journal'); run(r, 1.2);
  go(r, 'A', 'm00_lever'); run(r, 2.2); assert.ok(m.flags.m00_wedge); go(r, 'A', 'm00_panel'); run(r, 3.2); assert.equal(m00Step(m.flags), 'tape');
});

test('M00: сохранение посреди тира, проходы для навигации, обычный мир — без пролога', () => {
  const { r, m } = room('A'); go(r, 'A', 'm00_rack'); run(r, 0.6); const w = JSON.parse(JSON.stringify(m.saveState()));
  const b = room('A'); b.m.restore(w); assert.equal(m00Step(b.m.flags), 'shot'); assert.equal(b.r.enemies.filter((e: any) => e.def.id === 'target').length, 6); assert.equal(b.r.enemies.length, 6);
  const [x, z] = pathStep(94, 4, 90, 10); assert.ok(Math.abs(x - 94) < 0.1 && z > 7, 'из тира — через дверь');
  b.m.restart(); assert.ok(!b.m.flags.m00); assert.deepEqual(WORLD.m00, []);
});
