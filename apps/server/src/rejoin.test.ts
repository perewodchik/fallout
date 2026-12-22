// Возвращение героя: номер соединения новый, а роли, карты и письма в заданиях остаются его (renameId.ts).
// И разные сообщения не живут под одним именем: зеркало — «mirror», обыск — «look».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renameId } from './renameId.ts';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, INTERACT, PS, S, TRIM_COLORS } from '@db/shared';

function mk(dir: string | null) {
  WorldRoom.saveDir = dir; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, on: Record<string, any> = {};
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = (k: string, f: any) => { on[k] = f; }; r.onCreate();
  const enter = (id: string, heroId = '') => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId }); return r.players.get(id); };
  return { r, on, enter };
}

test('renameId: ключи, значения, Map, Set и массивы; пропущенное не трогает', () => {
  const skip = { id: 'old' }, o: any = { a: 'old', old: 1, m: new Map([['old', ['x']], ['k', 'old']] as any), s: new Set(['old', 'z']), l: [{ by: 'old' }], skip, self: null };
  o.self = o; renameId(o, 'old', 'new', [skip]);
  assert.equal(o.a, 'new'); assert.equal(o.new, 1); assert.ok(!('old' in o)); assert.deepEqual(o.m.get('new'), ['x']); assert.equal(o.m.get('k'), 'new');
  assert.ok(o.s.has('new') && !o.s.has('old')); assert.equal(o.l[0].by, 'new'); assert.equal(skip.id, 'old');
});
test('герой перезашёл: карты и роль его; напарник остаётся при своём', () => {
  const { r, enter } = mk(mkdtempSync(join(tmpdir(), 'db-rejoin-'))); const p = enter('s1', 'hero-0001'); enter('s2', 'hero-0002');
  const md = r.legends.mednogorsk; md.l08Owned.set('s1', ['c1']); md.l08Owned.set('s2', ['c2']); md.l09InsiderId = 's1';
  r.legends.p46.court.state.roles = { s1: 'defense', s2: 'observer' };
  r.onLeave(p.client); enter('s3', 'hero-0001');
  assert.deepEqual(md.l08Owned.get('s3'), ['c1']); assert.deepEqual(md.l08Owned.get('s2'), ['c2']); assert.equal(md.l09InsiderId, 's3');
  assert.equal(r.legends.p46.court.state.roles.s3, 'defense'); assert.equal(r.legends.p46.court.state.roles.s2, 'observer'); assert.equal(r.players.get('s2').id, 's2');
});
test('перезапуск сервера: прошлый номер героя сохранён', () => {
  const { r, enter } = mk(mkdtempSync(join(tmpdir(), 'db-rejoin-'))); enter('s1', 'hero-0001'); r.legends.mednogorsk.l08Owned.set('s1', ['c1']);
  const saved = JSON.parse(JSON.stringify(r.legends.save())), b = mk(mkdtempSync(join(tmpdir(), 'db-rejoin-'))); b.r.legends.restore(saved); b.enter('s9', 'hero-0001');
  assert.deepEqual(b.r.legends.mednogorsk.l08Owned.get('s9'), ['c1']);
});
test('обыск у зеркала не меняет внешность, зеркало меняет', () => {
  const { r, on, enter } = mk(null), p = enter('A'), it = INTERACT.find(i => i.mirror)!; p.s = { ...p.s, x: it.x, z: it.z }; p.state = PS.Ok;
  const was = JSON.stringify(p.look); on.look({ sessionId: 'A', send: () => {} }, { id: 'нет такого' }); assert.equal(JSON.stringify(p.look), was);
  const trim = TRIM_COLORS.find((c: string) => c !== p.color)!; on.mirror({ sessionId: 'A', send: () => {} }, { look: { ...DEFAULT_LOOK, trim } }); assert.equal(p.color, trim);
});
test('у каждого сообщения один обработчик', () => {
  const src = readFileSync(new URL('./WorldRoom.ts', import.meta.url), 'utf8'), ids = [...src.matchAll(/this\.onMessage\('([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
});
