// Холмы: задание деда Архипа «Чистая вода» — фильтр из дома №12, бак на башне, вентиль внизу, ключ от сундука в награду.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, INTERACT, S } from '@db/shared';

const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const use = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === id); assert.ok(it, `точка ${id} есть`); p.s = { ...p.s, x: (it as any).stand?.[0] ?? it!.x, z: (it as any).stand?.[1] ?? it!.z, y: (it as any).y ?? p.s.y }; r.mission.startUse(p, id); run(r, 6); };
const talk = (r: any, p: any, ...opts: number[]) => { use0(r, p, 'talk_h_ded'); for (const i of opts) { r.mission.choose(p, i); run(r, 0.05); } run(r, 5.2); };
const use0 = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; p.s = { ...p.s, x: it.x + 0.3, z: it.z }; r.mission.startUse(p, id); };

test('дед Архип: фильтр → бак → вентиль → ключ и крышки', () => {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const p = r.players.get('A'), f = r.mission.flags;
  talk(r, p, 1, 0);
  assert.ok(f.hw_job, 'дед попросил поменять фильтр');
  use(r, p, 'hw_filter'); assert.ok(f.hw_got && p.inv.water_filter, 'фильтр взяли под мойкой');
  use(r, p, 'hw_tank'); assert.ok(f.hw_fixed && !p.inv.water_filter, 'фильтр встал в бак');
  use(r, p, 'hw_valve'); assert.ok(f.hw_open, 'вентиль открыт');
  const caps = p.inv.caps ?? 0;
  talk(r, p);
  assert.ok(f.hw_done, 'дед принял работу');
  assert.equal(p.inv.ded_key, 1, 'ключ от сундука');
  assert.equal((p.inv.caps ?? 0) - caps, 40, 'и 40 крышек');
});
