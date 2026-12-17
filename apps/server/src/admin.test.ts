// Админка, «Телепорт»: у каждой строки таблицы готовности есть точка, туда можно встать, «обратно» возвращает, чужим страницам отказ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import express from 'express';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, PS, S, SERVER_HZ, WORLD, inDream, levelAt, pushOut } from '@db/shared';
import { readPlaces, serveAdmin, teleport } from './admin/Admin.ts';
import { SPOTS_OF } from './admin/places.ts';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const join = (id: string) => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); };
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const table = readPlaces(readFileSync(new URL('../../../docs/progress.md', import.meta.url), 'utf8'));

test('у каждого места из таблицы есть точка, и лишних точек нет', () => {
  assert.ok(table.rows.length > 30, `строк: ${table.rows.length}`); assert.ok(table.paper.length > 3);
  assert.deepEqual(table.rows.filter(r => !r.spots.length).map(r => r.name), [], 'места без точки');
  const names = new Set(table.rows.map(r => r.name)); assert.deepEqual(Object.keys(SPOTS_OF).filter(n => !names.has(n)), [], 'точки, которых нет в таблице');
  assert.deepEqual(SPOTS_OF['Убежище 67'].map(s => levelAt(s.at[0])), [1, 2, 3], 'подпись уровня совпадает с уровнем');
});
test('вдвоём можно встать в каждую точку: не в стене, не друг в друге, через секунду там же', () => {
  const { r, join } = room(), a = join('A'), b = join('B'); run(r, 0.2);
  for (const [name, spots] of Object.entries(SPOTS_OF)) for (const s of spots) {
    const taken: [number, number][] = [], id = `${name}: ${s.name}`; assert.equal(teleport(r, a, s, taken), '', id); assert.equal(teleport(r, b, s, taken), '', id);
    const [ax, az] = [a.s.x, a.s.z]; run(r, 1);
    for (const p of [a, b]) { const q = { x: p.s.x, z: p.s.z, y: p.s.y }; pushOut(q, WORLD.boxes, 0.35); assert.ok(Math.hypot(q.x - p.s.x, q.z - p.s.z) < 0.05, `${id}: в стене`); assert.equal(levelAt(p.s.x), levelAt(s.at[0]), `${id}: другой уровень`); assert.equal(p.state, PS.Ok); }
    assert.ok(Math.hypot(a.s.x - ax, a.s.z - az) < 1.5, `${id}: унесло`); assert.ok(s.dream || Math.hypot(a.s.x - b.s.x, a.s.z - b.s.z) > 0.6, `${id}: друг в друге`);
  }
});
test('лежачего поднимает, из сна выпускает, «обратно» возвращает на первое место', () => {
  const { r, join } = room(), p = join('A'); run(r, 0.2); const x = p.s.x, z = p.s.z;
  assert.match(teleport(r, p, null), /некуда/);
  p.state = PS.Down; p.hp = 0; assert.equal(teleport(r, p, SPOTS_OF['Сухой Ключ'][0]), ''); assert.equal(p.state, PS.Ok); assert.ok(p.hp > 0);
  teleport(r, p, SPOTS_OF['Сон Убежища 163'][0]); run(r, 1); assert.ok(inDream(p.s.x)); assert.ok(r.vaults.isInDream('A'));
  assert.equal(teleport(r, p, null), ''); run(r, 1); assert.ok(Math.hypot(p.s.x - x, p.s.z - z) < 0.5); assert.ok(!r.vaults.isInDream('A'));
});
test('страница и команда: хосту можно, гостю и чужой странице нельзя', async () => {
  const { r, join } = room(); join('A'); run(r, 0.2); let host = true;
  const app = express(); serveAdmin(app, () => host); const srv = app.listen(0, '127.0.0.1'); await new Promise(ok => srv.once('listening', ok)); const url = `http://127.0.0.1:${(srv.address() as any).port}`;
  const post = (origin: string, body: object) => fetch(`${url}/api/admin/teleport`, { method: 'POST', headers: { origin }, body: JSON.stringify(body) });
  try {
    assert.match(await (await fetch(`${url}/admin`)).text(), /Телепорт/); const d = await (await fetch(`${url}/api/admin`)).json() as any; assert.equal(d.players[0].name, 'A'); assert.equal(d.rows.length, table.rows.length);
    assert.equal((await post('http://evil.example', { player: 'A', place: 'Сухой Ключ', spot: 0 })).status, 403);
    assert.equal((await post(url, { player: 'A', place: 'constructor', spot: 0 })).status, 400);
    const ok = await post(url, { player: 'all', place: 'Сухой Ключ', spot: 0 }); assert.deepEqual(await ok.json(), { error: '' }); assert.ok(Math.hypot(r.players.get('A').s.x - 330, r.players.get('A').s.z - 551) < 9);
    host = false; assert.equal((await fetch(`${url}/admin`)).status, 403); assert.equal((await post(url, { player: 'A', back: true })).status, 403);
  } finally { srv.close(); }
});
