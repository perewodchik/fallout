// Обходы заданий (полиш Ж): дело не засчитывается без хода, а вышедший напарник не держит остальных
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, R04_STAKES, S } from '@db/shared';

function mk(ids: string[]) {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  const clients = ids.map(id => ({ sessionId: id, send: () => {} }));
  for (const c of clients) r.onJoin(c, { name: c.sessionId, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, clients, ps: ids.map(id => r.players.get(id)) };
}

test('подрыв «Изделия» в одиночку спрашивает «точно?», а не начинается сразу', () => {
  const { r, ps } = mk(['A']), l = r.legends.l01;
  l.startBlowVote(ps[0]);
  assert.ok(l.vote, 'открыто окно вопроса'); assert.ok(!r.legends.defuse.active);
  l.castBlowVote(ps[0], true); assert.ok(r.legends.defuse.active);
});

test('напарник вышел посреди голосования — оно не висит; вышел предложивший — снято', () => {
  const a = mk(['A', 'B']); a.r.legends.l01.startBlowVote(a.ps[0]); a.r.onLeave(a.clients[1]);
  assert.equal(a.r.legends.l01.vote, null); assert.ok(a.r.legends.defuse.active, 'оставшийся уже сказал «да»');
  const b = mk(['A', 'B']); b.r.legends.l01.startBlowVote(b.ps[0]); b.r.onLeave(b.clients[0]);
  assert.equal(b.r.legends.l01.vote, null); assert.ok(!b.r.legends.defuse.active);
});

test('R04: столб меряют у столба; напарник вышел — оставшийся меряет один', () => {
  const { r, clients, ps: [a, b] } = mk(['A', 'B']), u = r.legends.union, st = R04_STAKES[0];
  u.r04Start(a, 'rod'); u.r04Start(b, 'theodolite');
  a.s = { ...a.s, x: st.x + 200, z: st.z }; b.s = { ...b.s, x: st.x, z: st.z };
  assert.equal(u.r04PlaceRod(a, st.id, 0), false, 'издалека нельзя');
  assert.equal(u.r04Sight(b, st.id), false, 'рейки ещё нет');
  a.s = { ...a.s, x: st.x, z: st.z };
  assert.ok(u.r04PlaceRod(a, st.id, 0)); u.r04Sight(b, st.id); assert.deepEqual(u.r04.stakesDone, [st.id]);
  r.onLeave(clients[1]); assert.equal(u.r04.roles.get('A'), 'solo');
});

test('R03 и R07 не решаются до начала', () => {
  const { r, ps: [a] } = mk(['A']), u = r.legends.union;
  u.r03.active = true; assert.equal(u.r03Resolve(a, 'return'), false); assert.ok(!u.r03.done);
  assert.equal(u.r07ResolveAssault(a, 'aid_union'), false); assert.ok(!u.r07.done);
});
