// Жгут: исходы разговора ставят флаги, тетрадь уходит Лёне в эфир, звезда — шерифу Лаптеву.
// И утренний жребий Убежища 189 слышно только в убежище, а не на всей пустоши.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, VOLNA, V189, terrainAt } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; const said: any[] = [];
  r.broadcast = (t: string, m: any) => { if (t === 'fx') for (const f of m.fx ?? []) if (f.k === 'say') said.push(f); };
  r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate(); r.onJoin({ sessionId: 'a', send: () => {} }, { name: 'a', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' });
  return { r, p: r.players.get('a'), said };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: terrainAt(x, z), vx: 0, vz: 0 }; };

test('Жгут: исходы разговора — флаги легенд', () => {
  const { r } = room();
  r.mission.towns.endDialog('zhgut', 'zhgut_poems_hint', undefined);
  r.mission.towns.endDialog('zhgut', 'zhgut_secret_known', undefined);
  assert.ok(r.legends.get('zhgut_poems_hint')); assert.ok(r.legends.get('knows_zhgut_is_laptev_son'));
});

test('Жгут: тетрадь — Лёне, когда вышка открыта', () => {
  const { r, p, said } = room(); p.inv.zhgut_poems = 1;
  put(p, VOLNA.studio[0] + 2, VOLNA.studio[1]); run(r, 0.5);
  assert.equal(p.inv.zhgut_poems, 1, 'вышка ещё заперта');
  r.mission.flags.volna_open = true; run(r, 0.5);
  assert.ok(!p.inv.zhgut_poems); assert.ok(r.legends.get('zhgut_poems_aired')); assert.ok(said.some(f => f.who === 'Кривой Лёня'));
});

test('Жгут: звезда — шерифу Лаптеву', () => {
  const { r, p, said } = room(); p.inv.zhgut_tin_star = 1; run(r, 0.5);
  const lap = r.mission.towns.walkers.find((w: any) => w.d.id === 'laptev').talk;
  put(p, lap.x + 1, lap.z); run(r, 0.5);
  assert.ok(!p.inv.zhgut_tin_star); assert.ok(r.legends.get('zhgut_star_back')); assert.ok(said.some(f => f.who === 'Шериф Лаптев'));
});

test('Утренний жребий 189 не звучит на поверхности', () => {
  const { r, said } = room();
  r.vaults.v189Draw(); run(r, 0.1);
  const f = said.find(f => f.who === 'Автомат Судьбы (189)'); assert.ok(f?.near, 'у объявления есть радиус');
  assert.ok(f.near[0] > V189.hall.x0 && f.near[0] < V189.hall.x1);
});
