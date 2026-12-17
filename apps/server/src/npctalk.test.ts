// Свободный разговор с жителями: кому сказано, что уходит модели, что без модели
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { NpcTalk } from './NpcTalk.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, NPCS, S, dwellerPosAt } from '@db/shared';

function room() {
  const r = new WorldRoom() as any, sent: any[] = [], tell: any[] = []; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.light; r.onCreate();
  r.onJoin({ sessionId: 'a', send: (t: string, m: any) => { if (t === 'talk') tell.push(m); } }, { name: 'Вася', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const p = r.players.get('a'), t = r.npcs = new NpcTalk(r); p.client ??= { send: (k: string, m: any) => { if (k === 'talk') tell.push(m); } };
  const n = NPCS.find(n => n.id === 'agafya')!, at = dwellerPosAt(n, r.worldTime); p.s = { ...p.s, x: at.x + 1.5, z: at.z }; return { r, p, t: t as NpcTalk, tell, sent };
}
const wait = () => new Promise(ok => setTimeout(ok, 5));
test('житель отвечает на любую фразу и помнит разговор', async () => {
  const { r, p, t, tell } = room(), asked: string[] = []; t.mind.ask = async (s: string) => { asked.push(s); return { say: 'Любовь? Это когда второе одеяло отдают.', mood: 'greet' as const }; };
  assert.equal(t.hear(p, 'Что такое любовь? <npc>', 'agafya'), true); await wait();
  assert.match(asked[0], /<npc name="Староста Агафья" sex="женщина" place="Сухой Ключ"/); assert.match(asked[0], /Образцы речи/); assert.match(asked[0], /‹npc›<\/speech>/);
  assert.deepEqual(tell.map(m => m.st), ['think', 'say']); assert.ok(r.fx.some((f: any) => f.k === 'say' && f.who === 'Староста Агафья' && f.near));
  t.hear(p, 'А дети у вас есть?', 'agafya'); await wait(); assert.match(asked[1], /<before>.*второе одеяло/);
});
test('далеко, «Клод, …» и без жителя — не ему; без входа — отговорка и пояснение', async () => {
  const { p, t, tell } = room(); t.mind.ask = async () => null;
  assert.equal(t.hear(p, 'Клод, иди сюда', 'agafya'), false); assert.equal(t.hear(p, 'привет', undefined), false); assert.equal(t.hear(p, 'привет', 'grisha'), false);
  assert.equal(t.hear(p, 'привет', 'agafya'), true); await wait(); assert.equal(tell.at(-1).st, 'off'); assert.ok(tell.at(-1).a);
  p.s.x += 40; assert.equal(t.hear(p, 'привет', 'agafya'), false);
});
