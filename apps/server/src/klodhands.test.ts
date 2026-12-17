// Клод: садится рядом, играет на пианино, держит заплату и варит шов, находит место по снимку экрана
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { KlodCrew } from './Klod.ts';
import { castScreen } from './KlodEyes.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, S, SERVER_HZ } from '@db/shared';
function room() {
  const r = new WorldRoom() as any, sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, structuredClone(m)]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'V', send: () => {} }, { name: 'V', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  r.klod = new KlodCrew(r, null); r.klod.mind.check = async () => 'rules'; r.klod.mind.state = 'rules'; r.mission.flags.klodMet = true;
  return { r, sent, k: r.klod as KlodCrew, v: r.players.get('V') };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) { r.enemies = []; r.update(); } };
const said = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx).filter(f => f.k === 'say' && f.who === 'Клод').map(f => f.text);
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
test('Клод садится рядом с игроком и встаёт вместе с ним', () => {
  const { r, k, v } = room(); run(r, 1); put(v, 498.5, -339.6); run(r, 3); k.body!.teleport(500.5, -338);
  r.chairs.on(v, { x: 498.5, z: -340.2, y: 0, h: .46, yaw: -.8 }); assert.ok(r.chairs.of('V')); run(r, 14); assert.ok(r.chairs.of('klod'), k.body!.order.k);
  r.chairs.leave('V'); run(r, 1); assert.equal(r.chairs.of('klod'), undefined); assert.equal(k.body!.order.k, 'follow');
});
test('Клод играет на пианино', () => {
  const { r, k, v, sent } = room(); run(r, 1); put(v, 503, -341); k.body!.teleport(502, -340.5); k.chat(v, 'сыграй на пианино', true); run(r, 12);
  const n = sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx).filter(f => f.k === 'note'); assert.ok(n.length > 8, `${n.length}`); run(r, 40); assert.equal(r.chairs.of('klod'), undefined);
});
for (const [me, his, phrase] of [['leak_a', 'leak_b', ''], ['leak_b', 'leak_a', ''], ['', 'leak_b', 'Клод, вари шов'], ['', 'leak_a', 'держи заплату']]) test(`течь: я ${me || '—'}, он ${his} ${phrase}`, async () => {
  const { r, k, v, sent } = room(); const m = r.mission; run(r, 1); m.flags.mayorJob = true; const { INTERACT } = await import('@db/shared'); const a = INTERACT.find(i => i.id === (me || 'leak_a'))!;
  put(v, a.x, a.z + .6); k.body!.teleport(a.x, a.z + 4); run(r, .2);
  if (phrase) { k.chat(v, phrase, true); run(r, 6); const o = INTERACT.find(i => i.id === (his === 'leak_a' ? 'leak_b' : 'leak_a'))!; put(v, o.x, o.z + .6); m.startUse(v, o.id); run(r, 14); }
  else { m.startUse(v, me); run(r, 20); }
  assert.ok(m.flags.mayorDone);
});
test('точка на снимке → место на земле', () => {
  const q = [0, 0, 0, 1], [x, z] = castScreen([515, 2.5, -290, ...q, 70, 1.78], 50, 70); assert.ok(Math.abs(x - 515) < .5 && z < -291);
});
