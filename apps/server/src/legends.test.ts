// Тесты каркаса M6.5 П0: флаги мира с сохранением, отложенные эффекты по часам долины, реплики-реакции NPC.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, S, npcReaction } from '@db/shared';

function mkRoom(dir: string | null) {
  process.env.DEBUG_CMDS = '1';
  WorldRoom.saveDir = dir; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any;
  const handlers = new Map<string, (c: any, m: any) => void>();
  const sent: { type: string; data: any }[] = [];
  r.broadcast = (type: string, data: any) => { sent.push({ type, data }); };
  r.setSimulationInterval = () => {};
  r.setPatchRate = () => {};
  r.onMessage = (type: string, fn: (c: any, m: any) => void) => { handlers.set(type, fn); };
  r.onCreate();
  const join = (sid: string, heroId = '') => {
    const c = { sessionId: sid, send: (type: string, data: any) => sent.push({ type, data }) };
    r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId });
    return c;
  };
  return { r, join, handlers, sent };
}

test('П0: флаг мира ставится командой отладки и переживает перезапуск сервера', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-legends-'));
  const a = mkRoom(dir);
  const ca = a.join('A', 'hero-leg-1111');
  const dbg = a.handlers.get('dbg');
  assert.ok(dbg, 'обработчик отладки dbg зарегистрирован');
  dbg!(ca, { flag: ['izdelie_bomb', 'sun'] });
  assert.equal(a.r.legends.get('izdelie_bomb'), 'sun');
  a.r.onDispose();

  // «Перезапуск»: новая комната с той же папкой сохранений
  const b = mkRoom(dir);
  b.join('A2', 'hero-leg-1111');
  assert.equal(b.r.legends.get('izdelie_bomb'), 'sun');
  assert.ok(b.sent.some(m => m.type === 'legends' && m.data?.flags?.izdelie_bomb === 'sun'), 'клиент получает флаги при входе');
  WorldRoom.saveDir = null;
});

test('П0: отложенный эффект срабатывает по часам долины и переживает перезапуск до срабатывания', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-legends-delay-'));
  const a = mkRoom(dir);
  a.join('A', 'hero-leg-2222');
  a.r.setWorldTime(10 * 60, 1); // День 1, 10:00
  a.r.legends.scheduleIn('mail_test', 2, 0, {
    setFlags: { mail_arrived: true, mail_sender: 'agafya' },
    say: { who: 'Почта', text: 'Письмо дошло до адресата.' },
    kind: 'mail',
  });
  // День 2, 09:00 — ещё рано
  a.r.setWorldTime(9 * 60, 2);
  a.r.legends.step(a.r.worldDay, a.r.worldTime);
  assert.equal(a.r.legends.get('mail_arrived'), undefined);
  a.r.onDispose();

  // Перезапуск до срабатывания эффекта
  const b = mkRoom(dir);
  b.join('A2', 'hero-leg-2222');
  let fired = 0;
  b.r.legends.onEffect('mail', () => { fired++; });
  assert.equal(b.r.legends.delayed.length, 1);
  // День 3, 10:05 — пора сработать
  b.r.setWorldTime(10 * 60 + 5, 3);
  b.r.legends.step(b.r.worldDay, b.r.worldTime);
  assert.equal(b.r.legends.get('mail_arrived'), true);
  assert.equal(b.r.legends.get('mail_sender'), 'agafya');
  assert.equal(fired, 1);
  assert.equal(b.r.legends.delayed.length, 0);
  assert.ok(b.r.fx.some((x: any) => x.k === 'say' && x.who === 'Почта'));
  WorldRoom.saveDir = null;
});

test('П0: NPC произносит реакцию на выставленный флаг мира при разговоре', () => {
  const a = mkRoom(null);
  a.join('A');
  const p = a.r.players.get('A');
  assert.equal(npcReaction('agafya', a.r.legends.flags), null);
  a.r.legends.set('izdelie_bomb', 'blown');
  const expected = npcReaction('agafya', a.r.legends.flags);
  assert.ok(expected && expected.line.includes('хлопок'));

  a.r.fx.length = 0;
  a.r.mission.openDialog(p, 'agafya');
  assert.ok(a.r.fx.some((x: any) => x.k === 'say' && x.text === expected!.line), 'Агафья реагирует на взрыв Изделия');

  // Повторный разговор при том же флаге не дублирует ту же самую фразу
  a.r.fx.length = 0;
  a.r.mission.openDialog(p, 'agafya');
  assert.ok(!a.r.fx.some((x: any) => x.k === 'say' && x.text === expected!.line));

  // Смена флага снова открывает реакцию
  a.r.legends.set('izdelie_bomb', 'sun');
  a.r.fx.length = 0;
  a.r.mission.openDialog(p, 'agafya');
  assert.ok(a.r.fx.some((x: any) => x.k === 'say' && x.text.includes('Зотов')));
});

test('отладка kill: гибнут только враги — охрана на посту, свои и жители живут, розыска нет', () => {
  const a = mkRoom(null); const ca = a.join('A'); const dbg = a.handlers.get('dbg')!;
  const p = a.r.players.get('A'); const [x, z] = [p.s.x + 6, p.s.z];
  dbg(ca, { spawn: ['guard', x, z] }); dbg(ca, { spawn: ['guard', x + 2, z], passive: true });
  const [foe, post] = a.r.enemies.slice(-2); const ally = a.r.spawnAt(foe.def, x + 4, z); ally.ally = true; const civ = a.r.spawnAt(foe.def, x + 6, z); civ.tag = 'civil';
  dbg(ca, { kill: true });
  assert.ok(foe.hp <= 0, 'враг убит');
  for (const e of [post, ally, civ]) assert.ok(e.hp > 0, 'не враг — жив');
  assert.deepEqual(Object.keys(a.r.mission.flags).filter(k => /want/.test(k) && a.r.mission.flags[k]), []);
});
