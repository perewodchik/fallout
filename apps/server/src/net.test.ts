// Интеграционный тест: сервер + два клиента (SDK Colyseus в Node).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client } from '@colyseus/sdk';
import { ROOM } from '@db/shared';
import { WorldRoom } from './WorldRoom.ts';

test('два игрока видят друг друга, сервер применяет ввод', async () => {
  const server = new Server({ transport: new WebSocketTransport(), greet: false });
  server.define(ROOM, WorldRoom);
  await server.listen(7799, '127.0.0.1');
  const a = await new Client('ws://127.0.0.1:7799').joinOrCreate(ROOM, { name: 'Вася' });
  const b = await new Client('ws://127.0.0.1:7799').joinOrCreate(ROOM, { name: 'Маша' });
  let lastA: any = null, lastB: any = null;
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
  assert.equal(me[6], 'Вася');
  // мусорный ввод не ломает сервер
  a.send('in', { inputs: [{ seq: 'x' }, null, { seq: 1e12, mx: 1e9, mz: NaN, yaw: 'q' }] });
  await new Promise(r => setTimeout(r, 200));
  assert.ok(Number.isFinite(lastB.p.find((p: any) => p[0] === a.sessionId)[1]));
  await a.leave(); await b.leave(); await server.gracefullyShutdown(false);
});
