// Разговоры идут независимо (К-21), а видимость людей и вещей по данным знает о флагах легенд (К-12)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, S, terrainAt } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, got: Record<string, any[]> = { A: [], B: [] };
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  for (const id of ['A', 'B']) r.onJoin({ sessionId: id, send: (t: string, m: any) => { if (t === 'dlg') got[id].push(m); } }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' });
  return { r, m: r.mission, a: r.players.get('A'), b: r.players.get('B'), got };
}
const near = (m: any, p: any, npc: string) => { const [x, z] = m.npcPos(npc); p.s = { ...p.s, x: x + 1, z, y: terrainAt(x + 1, z), vx: 0, vz: 0 }; };

test('двое говорят с разными людьми в разных концах карты', () => {
  const { r, m, a, b, got } = room(); near(m, a, 'agafya'); near(m, b, 'gaika');
  m.openDialog(a, 'agafya'); r.update(); assert.equal(got.A.at(-1).npc, 'agafya'); assert.ok(!got.B.at(-1)?.node, 'далёкий разговор не закрывает экран');
  m.openDialog(b, 'gaika'); r.update(); assert.equal(m.talks.size, 2); assert.equal(got.B.at(-1).npc, 'gaika'); assert.equal(got.A.at(-1).npc, 'agafya');
  m.choose(b, -1); assert.equal(m.talks.size, 1, 'закрылся только свой'); assert.equal(got.B.at(-1).node, null); assert.equal(got.A.at(-1).npc, 'agafya');
});
test('напарник рядом слышит разговор, отошёл — экран свободен; говорящий ушёл — разговор закрыт', () => {
  const { r, m, a, b, got } = room(); near(m, a, 'agafya'); near(m, b, 'agafya'); m.openDialog(a, 'agafya'); r.update();
  assert.equal(got.B.at(-1).speaker, 'A'); b.s = { ...b.s, x: b.s.x + 60 }; r.update(); assert.equal(got.B.at(-1).node, null);
  a.s = { ...a.s, x: a.s.x + 60 }; r.update(); assert.equal(m.talks.size, 0);
  assert.ok(DIALOGS.agafya);
});
test('флаги из данных (needs, show, gone) не проверяют мимо легенд', () => {
  const bad: string[] = [], walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== 'node_modules') walk(p); } else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/flags\[\w+\.(needs|show|gone|needFlag)\]/.test(l)) bad.push(`${p}:${i + 1}`); }); } };
  const src = join(import.meta.dirname, '../..'); walk(join(src, 'server/src')); walk(join(src, 'client/src')); assert.deepEqual(bad, []);
});
