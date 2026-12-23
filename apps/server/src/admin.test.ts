// Админка, «Телепорт»: у каждой строки таблицы готовности есть точка, туда можно встать, «обратно» возвращает, чужим страницам отказ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, PS, S, SERVER_HZ, WORLD, inDream, levelAt, pushOut } from '@db/shared';
import { readPlaces, serveAdmin, teleport } from './admin/Admin.ts';
import { runAdminOp } from './admin/AdminOps.ts';
import { readGameProgress, updateGameProgress } from './admin/ProgressParser.ts';
import { createSnapshot, deleteSnapshot, listSnapshots, renameSnapshot, restoreSnapshot } from './admin/Snapshots.ts';
import { Saves } from './persistence.ts';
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
  assert.deepEqual(SPOTS_OF['Убежище 67'].filter(s => s.name.startsWith('Уровень')).map(s => levelAt(s.at[0])), [1, 2, 3], 'подпись уровня совпадает с уровнем');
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

test('телепорт существующей машины к игроку: не плодит новые, восстанавливает и проверяет поверхность', () => {
  const { r, join } = room(), p = join('A'); run(r, 0.2);
  const countBefore = r.garage.cars.length;
  assert.ok(countBefore > 0);
  // Переносим игрока на поверхность (Солнечные Холмы)
  assert.equal(teleport(r, p, SPOTS_OF['Солнечные Холмы'][0]), '');
  const car = r.garage.cars[0];
  car.hp = 0; car.gone = 25; car.fuse = 3;
  const res = runAdminOp(r, 'car.bring', { carId: car.id, pid: 'A' });
  assert.equal(res.ok, true, res.error);
  assert.equal(r.garage.cars.length, countBefore, 'новых машин не создано');
  assert.equal(car.gone, 0); assert.equal(car.fuse, 0); assert.equal(car.hp, car.def.hp);
  assert.ok(Math.hypot(car.s.x - p.s.x, car.s.z - p.s.z) < 18, 'машина рядом с игроком');
  // Под землёй (Убежище 67) машину подогнать нельзя
  assert.equal(teleport(r, p, SPOTS_OF['Убежище 67'][0]), '');
  const under = runAdminOp(r, 'car.bring', { carId: car.id, pid: 'A' });
  assert.equal(under.ok, false);
  assert.match(under.error ?? '', /поверхности/);
});

test('действия с игроком и миром: лечение, выдача, опыт, god, freeze, время, враги', () => {
  const { r, join } = room(), p = join('A'); run(r, 0.2);
  p.hp = 10; p.rads = 300; p.state = PS.Down;
  assert.equal(runAdminOp(r, 'player.heal', { pid: 'A', rads: true }).ok, true);
  assert.equal(p.state, PS.Ok); assert.equal(p.hp, p.maxHp); assert.equal(p.rads, 0);

  assert.equal(runAdminOp(r, 'player.give', { pid: 'A', items: { stim: 3 } }).ok, true);
  assert.ok((p.inv.stim ?? 0) >= 3);
  assert.equal(runAdminOp(r, 'player.take', { pid: 'A', items: { stim: 2 } }).ok, true);
  assert.equal(runAdminOp(r, 'player.caps', { pid: 'A', mode: 'set', amount: 777 }).ok, true);
  assert.equal(p.inv.caps, 777);

  assert.equal(runAdminOp(r, 'player.xp', { pid: 'A', setLevel: 5 }).ok, true);
  assert.equal(p.level, 5);
  assert.equal(runAdminOp(r, 'player.resetProg', { pid: 'A' }).ok, true);

  assert.equal(runAdminOp(r, 'player.god', { pid: 'A', on: true }).ok, true);
  const hpBefore = p.hp; r.hurt(p, 50, -1); assert.equal(p.hp, hpBefore, 'god блокирует урон');
  assert.equal(runAdminOp(r, 'player.god', { pid: 'A', on: false }).ok, true);

  assert.equal(runAdminOp(r, 'player.freeze', { pid: 'A', on: true }).ok, true);
  assert.equal(p.frozen, true);
  assert.equal(runAdminOp(r, 'world.time', { minutes: 720, day: 3, paused: true }).ok, true);
  assert.equal(r.worldDay, 3); assert.equal(r.clockPaused, true);
});

test('защита битых сохранений и снимки', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-test-'));
  try {
    const saves = new Saves(dir);
    writeFileSync(join(dir, 'world.json'), '{broken json', 'utf8');
    assert.equal(saves.loadWorld(), null);
    assert.ok(readdirSync(dir).some(f => f.startsWith('world.corrupt-')), 'битый файл отложен в сторону');

    saves.saveWorld({ stage: 9, flags: { ok: true }, hvat: '', wipe: 0, done: false });
    const snap = createSnapshot(dir, { label: 'Перед проверкой', kind: 'manual', stage: 9 });
    assert.equal(listSnapshots(dir).items.length, 1);
    assert.equal(renameSnapshot(dir, snap.id, 'Новое имя')?.label, 'Новое имя');

    saves.saveWorld({ stage: 2, flags: {}, hvat: '', wipe: 0, done: false });
    assert.equal(restoreSnapshot(dir, snap.id).ok, true);
    assert.equal(saves.loadWorld()?.stage, 9);
    assert.equal(deleteSnapshot(dir, snap.id), true);
    assert.equal(listSnapshots(dir).items.length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('парсер готовности игры и синхронизация багов через API', async () => {
  const prog = readGameProgress(readFileSync(new URL('../../../docs/progress.md', import.meta.url), 'utf8'));
  assert.ok(prog.places.length > 25);
  assert.ok(prog.quests.length > 20);
  assert.ok(prog.summary.overallPct > 0 && prog.summary.overallPct <= 100);
  assert.ok(prog.summary.byGroup.length >= 6);

  const sampleMd = readFileSync(new URL('../../../docs/progress.md', import.meta.url), 'utf8');
  const upd = updateGameProgress(sampleMd, { kind: 'places', name: 'Колесо', done: '60%', checked: 'да', todo: 'Проверить гонки' });
  assert.equal(upd.ok, true);
  const after = readGameProgress(upd.md!);
  const wheel = after.places.find(p => p.name === 'Колесо')!;
  assert.equal(wheel.done, '60%'); assert.equal(wheel.pct, 60); assert.equal(wheel.checked, 'да'); assert.equal(wheel.todo, 'Проверить гонки');

  const bugsDir = mkdtempSync(join(tmpdir(), 'db-admin-bugs-'));
  const app = express();
  serveAdmin(app, () => true, bugsDir);
  const srv = app.listen(0, '127.0.0.1');
  await new Promise(ok => srv.once('listening', ok));
  const url = `http://127.0.0.1:${(srv.address() as any).port}`;
  try {
    const created = await (await fetch(`${url}/api/admin/bugs`, {
      method: 'POST', headers: { origin: url },
      body: JSON.stringify({ text: 'Тестовый баг из админки', place: 'Ржавый Брод' }),
    })).json() as any;
    assert.equal(created.bug.id, '001');
    assert.equal(created.bug.fixed, false);
    assert.ok(existsSync(join(bugsDir, 'BUGS.md')));

    const list1 = await (await fetch(`${url}/api/admin/bugs`)).json() as any;
    assert.equal(list1.bugs.length, 1);

    const toggled = await (await fetch(`${url}/api/admin/bugs/001/toggle`, {
      method: 'POST', headers: { origin: url },
      body: JSON.stringify({ fixed: true, note: 'исправлено в тесте' }),
    })).json() as any;
    assert.equal(toggled.bug.fixed, true);
    assert.match(readFileSync(join(bugsDir, 'BUGS.md'), 'utf8'), /исправлено в тесте/);
  } finally {
    srv.close();
    rmSync(bugsDir, { recursive: true, force: true });
  }
});
