// Интеграционный тест: сервер + два клиента (SDK Colyseus в Node).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client } from '@colyseus/sdk';
import { ROOM, DEFAULT_LOOK, DEFAULT_PROFILE } from '@db/shared';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;   // тесты не пишут сохранения на диск

test('два игрока видят друг друга, сервер применяет ввод', async () => {
  const server = new Server({ transport: new WebSocketTransport(), greet: false });
  server.define(ROOM, WorldRoom);
  await server.listen(7799, '127.0.0.1');
  const a = await new Client('ws://127.0.0.1:7799').joinOrCreate(ROOM, { name: 'Вася', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  // Маша — с той же окантовкой и поддельным ПРОФИЛЕМ (все 10)
  const b = await new Client('ws://127.0.0.1:7799').joinOrCreate(ROOM, { name: 'Маша', look: { ...DEFAULT_LOOK, sex: 'f', hair: 'Hair_Long' }, profile: { stats: { СИЛ: 10, ВОС: 10, ВЫН: 10, ИНТ: 10, ХАР: 10, ЛОВ: 10, УДЧ: 10 }, tags: [], bg: 0 } });
  let lastA: any = null, lastB: any = null, roster: any = null;
  b.onMessage('roster', r => roster = r); a.onMessage('roster', () => {});
  a.onMessage('snap', s => lastA = s); b.onMessage('snap', s => lastB = s);
  a.onMessage('hello', () => {}); b.onMessage('hello', () => {}); a.onMessage('pong', () => {}); b.onMessage('pong', () => {});
  await new Promise(r => setTimeout(r, 300));
  const z0 = lastA.p.find((p: any) => p[0] === a.sessionId)[3];
  // Вася идёт вперёд (−z) 60 шагов по 1/60 с
  for (let seq = 0; seq < 60; seq += 6) a.send('in', { inputs: Array.from({ length: 6 }, (_, k) => ({ seq: seq + k, mx: 0, mz: -1, yaw: 0, jump: false, sprint: false, crouch: false })) });
  await new Promise(r => setTimeout(r, 1500));
  const me = lastB.p.find((p: any) => p[0] === a.sessionId);
  assert.equal(lastB.p.length, 2, 'Маша видит двоих');
  assert.equal(lastB.acks[a.sessionId], 59, 'все 60 вводов применены');
  assert.ok(me[3] < z0 - 2.4, `Вася сдвинулся вперёд: ${z0} → ${me[3]}`);
  assert.equal(roster.players.length, 2);
  const [va, ma] = [roster.players.find((p: any) => p.name === 'Вася'), roster.players.find((p: any) => p.name === 'Маша')];
  assert.notEqual(va.color, ma.color, 'цвета игроков различаются');
  assert.equal(ma.look.sex, 'f');
  // начальный экран: /api/info знает, кто в игре и где сюжет
  const info = WorldRoom.info();
  assert.deepEqual(info.players.map(p => p.name).sort(), ['Вася', 'Маша']);
  assert.equal(info.chapter, 1); assert.ok(info.stage.length > 0, 'название текущей цели');
  // мусорный ввод не ломает сервер
  a.send('in', { inputs: [{ seq: 'x' }, null, { seq: 1e12, mx: 1e9, mz: NaN, yaw: 'q' }] });
  await new Promise(r => setTimeout(r, 200));
  assert.ok(Number.isFinite(lastB.p.find((p: any) => p[0] === a.sessionId)[1]));
  await a.leave(); await b.leave(); await server.gracefullyShutdown(false);
});
